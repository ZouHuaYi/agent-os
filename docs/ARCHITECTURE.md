# 架构说明

## 总览

系统主流程由 `runAgent(task)` 驱动，按以下阶段推进：

1. `planning`: 任务规划与能力匹配
2. `executing`: 工具节点执行
3. `validating`: 输出质量与安全对齐校验
4. `scoring`: 任务/工具评分与策略更新
5. `memory`: 长时记忆写入与压缩
6. `done`: 完成并输出结果

## 核心模块

- `src/core/agent.ts`: 主流程编排
- `src/core/kernel.ts`: 生命周期推进与阶段日志
- `src/core/lifecycle.ts`: 阶段状态定义

## 规划层（planning）

- `difficulty.ts`: 按任务长度估计难度（low/medium/high）
- `capability.ts`: 根据任务关键词匹配所需工具
- `taskGraph.ts`: 生成只读执行图（`TaskGraph`）
- `driftDetector.ts`: 检查空任务、空图、未知工具等漂移条件

当前默认规划策略：

- 所有任务至少包含 `llm` 节点
- 中高难度且需要搜索时，增加 `search` 节点

## 执行层（execution）

- `executor.ts`: 顺序执行节点并维护输出
- `scheduler.ts`: 为工具运行封装超时
- `stateMachine.ts`: 节点状态机（pending/running/succeeded/failed/timeout）
- `interrupt.ts`: 中断钩子机制

## 校验层（validation）

- `resultValidator.ts`: 空结果、长度、相关性校验
- `alignmentValidator.ts`: 拦截风险 token（如 `jailbreak`）

## 评分层（scoring）

- `taskScorer.ts`: 对结果打分（0~1）
- `toolScorer.ts`: 记录每个工具的调用次数和累计分
- `strategyUpdater.ts`: 根据近期得分动态更新记忆写入阈值

## 记忆层（memory）

- `longTerm.ts`: 任务记忆读写到 `storage/memory.json`
- `compressor.ts`: 超过上限时压缩历史记录
- `shortTerm.ts`: 进程内短时记忆缓冲
- `vectorStore.ts`: 简易向量存储与检索

## 存储数据结构

- `storage/memory.json`
  - `task`: 原始任务
  - `result`: 输出结果
  - `score`: 得分
  - `time`: 写入时间戳
  - `summary`(可选): 压缩后的摘要
- `storage/tools.json`
  - `<toolName>.runs`: 调用次数
  - `<toolName>.totalScore`: 累计得分
- `storage/strategies.json`
  - `memoryWriteThreshold`: 当前记忆写入阈值
  - `recentScores`: 最近 20 次得分窗口
