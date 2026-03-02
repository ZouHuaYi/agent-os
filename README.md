# Agent OS

一个基于 TypeScript 的轻量级 Agent 运行时示例，包含任务规划、执行、校验、评分和记忆写入的完整闭环。

## 功能概览

- 任务规划：根据任务难度和能力匹配生成执行图
- 执行调度：按节点运行工具，支持超时控制和中断钩子
- 结果校验：任务相关性校验 + 对齐安全校验
- 评分反馈：任务得分、工具得分、策略阈值更新
- 记忆管理：长时记忆写入与压缩

## 项目结构

```text
agent-os/
├─ index.ts                 # 入口
├─ src/
│  ├─ core/                 # 核心编排
│  ├─ planning/             # 规划与漂移检测
│  ├─ execution/            # 执行/状态机/调度/中断
│  ├─ validation/           # 结果与对齐校验
│  ├─ scoring/              # 评分与策略更新
│  ├─ memory/               # 记忆读写与压缩
│  ├─ tools/                # 工具抽象与注册
│  └─ utils/                # 公共工具
├─ storage/                 # 持久化 JSON 数据
├─ dist/                    # 编译产物
└─ docs/                    # 补充文档
```

## 环境要求

- Node.js 20+
- npm 10+

## 快速开始

```bash
npm install
npm run dev -- "Explain quantum computing"
```

生产运行：

```bash
npm run build
npm start -- "Explain quantum computing"
```

## 执行流程

1. `runAgent(task)` 进入 `planning` 阶段并生成 `TaskGraph`
2. 进行漂移检测，失败则中断
3. 执行图逐节点运行工具，记录执行状态
4. 校验输出（相关性 + 安全对齐）
5. 按校验结果打分并更新工具统计/策略阈值
6. 达到阈值时写入长期记忆并按需压缩

## 存储文件说明

- `storage/memory.json`: 任务历史、结果、得分、时间戳
- `storage/tools.json`: 每个工具的运行次数与累计分
- `storage/strategies.json`: 记忆写入阈值与最近得分窗口

## 扩展指南

1. 新增工具：继承 `BaseTool` 并在 `src/tools/registry.ts` 注册
2. 自定义规划：修改 `src/planning/taskGraph.ts` 的节点生成逻辑
3. 自定义中断：通过 `interruptController.addHook(...)` 注入中断条件
4. 自定义评分：调整 `src/scoring/taskScorer.ts` 与 `src/scoring/strategyUpdater.ts`

## 文档索引

- [架构说明](docs/ARCHITECTURE.md)
- [Git 协作规范](docs/GIT_WORKFLOW.md)
