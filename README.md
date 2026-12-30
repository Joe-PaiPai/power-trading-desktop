# 电衡 · 广西售电交易工作台

当前版本为 **v0.8 离线交互原型**，面向代理一家零售用户的广西售电公司。可按月、日和小时核对交易持仓与负荷，试算交易计划，管理本地批次。Windows 桌面程序尚未打包。

**换机继续开发请先读 [AGENTS.md](AGENTS.md)**。里面记录了开发进度、已确认的业务规则、暂定口径、下一项任务和验收方法。详细设计见 [设计说明](design/设计说明.md)。

## 从新设备开始

安装 Git 和 Node.js 24，在终端执行以下命令。已克隆仓库时从项目根目录执行最后两行即可，无需 npm install。

```powershell
git clone https://github.com/Joe-PaiPai/power-trading-desktop.git
Set-Location power-trading-desktop
node design/ledger.test.cjs
node design/demo.cjs
```

测试成功会显示 `Ledger tests passed`。用浏览器打开第二条 Node 命令打印的本地 HTML 路径。演示文件使用合成数据，修改源码后重新生成。它仅用于开发验收。

## 交给新设备上的 AI

可以直接发送以下内容。

> 阅读根目录 AGENTS.md 和 design/设计说明.md，先检查 git status、最近提交和现有测试。按照 AGENTS.md 的下一项未完成任务继续开发，使用合成数据验证，不上传业务文件。结束前更新进度、测试结果和下一步。

## 数据边界

公开仓库只包含程序、设计和合成测试。真实参考表、浏览器本地存储和明文 JSON 备份均不随 Git 同步。若需要迁移已有工作记录，按 [换机说明](AGENTS.md#迁移已有工作记录) 操作。
