# 架构说明

## 总览

系统主流程由 `runAgent(task)` 驱动，阶段保持不变：

1. `planning`
2. `executing`
3. `validating`
4. `scoring`
5. `memory`
6. `done`

## V2: 向量语义记忆

新增模块：

- `src/memory/embeddingService.ts`: embedding 生成（当前 sha256 模拟）
- `src/memory/vectorStore.ts`: 本地 JSON 向量存储 + 余弦检索
- `src/memory/retriever.ts`: 相似案例检索
- `src/memory/memoryManager.ts`: 向量长期记忆写入

行为：

- 规划阶段检索相似历史案例，增强 LLM 输入
- 漂移检测加入语义相似度阈值（< 0.6 视为偏离）

## V3: 工具权重进化

`src/scoring/toolScorer.ts` 持久化字段：

- `weight`
- `success`
- `fail`
- `avgLatency`
- `rollback`
- `runs`
- `totalScore`

`src/execution/executor.ts` 输出工具运行指标：

- 成功/失败
- 是否超时
- 延迟毫秒

`scheduler.chooseTool()` 按权重选择候选工具。

## V4: 策略竞争进化

`src/scoring/strategyUpdater.ts` 维护固定策略白名单：

- `simple`
- `search_then_llm`

规则：

- 仅在固定策略集合中选权重最高者
- 执行后用 EWMA 更新策略权重
- 根据近期得分动态更新记忆写入阈值

## 稳定性约束

- 不运行时创建新策略名
- 不运行时生成新图结构模板
- 执行图结构仅来自代码内固定模板

## 可回滚

状态写入前会保存快照：

- `storage/tools.last.json`
- `storage/strategies.last.json`
- `storage/vectorMemory.last.json`

并提供回滚函数：

- `rollbackToolScore()`
- `rollbackStrategyState()`

## 可观测

日志包含：

- 生命周期阶段
- 节点执行状态
- 每个工具节点的执行指标
- 任务最终分数、策略名、漂移相似度
