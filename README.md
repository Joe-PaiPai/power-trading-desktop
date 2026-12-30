# 电衡 · 广西售电交易工作台

当前版本为 **V1.0 Windows x64 单文件桌面版**，面向代理一家零售用户的广西售电公司。可按月、日和小时核对交易持仓与负荷，试算交易计划，管理本地批次。交易文件格式待确认，桌面版保留手工录入和文件预览接口。

**换机继续开发请先读 [AGENTS.md](AGENTS.md)**。里面记录了开发进度、已确认的业务规则、暂定口径、下一项任务和验收方法。详细设计见 [设计说明](design/设计说明.md)。

## 换机继续开发

请使用 **main 分支**。已发布的 [V1.0](https://github.com/Joe-PaiPai/power-trading-desktop/releases/tag/V1.0) 附件为加图标前的 EXE，标签对应更早的提交。单文件启动器、图标和最新交接说明都在 main。无需复制任何业务资料即可用合成数据开发。

```powershell
git clone --branch main https://github.com/Joe-PaiPai/power-trading-desktop.git
Set-Location power-trading-desktop
git status -sb
git log -5 --oneline
```

已有工作副本先检查本地改动，工作区干净时切到 main 并执行 `git pull --ff-only`。下一步按 [P3.2 验收清单](AGENTS.md#p32-桌面可靠性) 验证存储和恢复。

## 桌面版

在 Windows 10/11 x64 安装 WebView2 Evergreen Runtime、.NET Framework 4.8 和 Node.js 24。构建使用系统 Framework64 的 csc.exe，首次构建从 NuGet 获取固定版本的 WebView2 SDK 并核对 SHA-256。在仓库根目录运行以下 PowerShell 命令。

```powershell
./desktop/build.ps1 -Test
./dist/Dianheng-V1.0-win-x64.exe
```

启动时根据鼠标所在显示器的工作区决定窗口大小，空间不足时自动最大化。缩窄窗口后导航和指标卡自动重排，宽表格可在表内左右滚动。

部署时只需复制 dist/Dianheng-V1.0-win-x64.exe。程序启动时在本机用户目录释放运行文件，退出后清理。运行无需 Node。程序未签名。测试模式在临时目录生成合成数据库和界面预览，不读取私人快照。

首次启动默认使用合成演示数据。正式核对前关闭程序，把本人可信的原 data/reference.js 快照通过私有渠道复制至 `%LOCALAPPDATA%\Dianheng\reference.js`，重开后检查右上角来源。仅支持本项目旧快照结构。快照内容变化会切换到独立数据库，原记录仍在原库。演示库独立。通过“录入核对 → 批次管理”新增成交，先预览再确认。

计划、批次和恢复前副本保存在该目录的 SQLite 文件中，未加密。原浏览器记录不会自动迁移。换机或从浏览器迁移时在旧版“备份与恢复”下载 JSON，使用相同快照在新版预览恢复，核实后再清理旧设备。请妥善保管明文备份。

## 浏览器原型开发

安装 Git 和 Node.js 24，在终端执行以下命令。已克隆仓库时从项目根目录执行最后两行即可，无需 npm install。

```powershell
git clone https://github.com/Joe-PaiPai/power-trading-desktop.git
Set-Location power-trading-desktop
node design/ledger.test.cjs
node design/demo.cjs
```

测试成功会显示 `Ledger tests passed`。用浏览器打开第二条 Node 命令打印的本地 HTML 路径。演示文件使用合成数据，修改源码后重新生成。它仅用于开发验收。

## 年度成交 Excel 导入（仅旧浏览器原型，暂停扩展）

进入“导入核对 → Excel 导入”，下载空白模板。按填写说明录入年度集中竞价、双边协商或滚动撮合成交，保存为 .xlsx，选择工作表预览。修正全部错误后整批保存为草稿，再到“批次管理”逐笔核对入账。当前仅支持电衡自定义模板，尚未验证交易中心原始格式。

运行时使用随仓库附带的 [ExcelJS 4.4.0](https://www.npmjs.com/package/exceljs/v/4.4.0) 浏览器构建，[MIT 许可证](design/vendor/ExcelJS-LICENSE.txt)。本地读取，不向外部服务发送工作簿。

## 交给新设备上的 AI

可以直接发送以下内容。

> 阅读根目录 AGENTS.md 和 design/设计说明.md，先检查 git status、最近提交和现有测试。按照 AGENTS.md 的下一项未完成任务继续开发，使用合成数据验证，不上传业务文件。结束前更新进度、测试结果和下一步。

## 数据边界

公开仓库只包含程序、设计和合成测试。真实参考表、浏览器本地存储和明文 JSON 备份均不随 Git 同步。若需要迁移已有工作记录，按 [换机说明](AGENTS.md#迁移已有工作记录) 操作。
