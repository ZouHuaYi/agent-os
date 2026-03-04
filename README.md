# Agent OS

一个基于 TypeScript 的轻量级 Agent 运行时，当前已实现稳定优先的 V2/V3/V4 演进能力：

- V2: 向量语义记忆（长期记忆 + 相似案例增强 + 偏离检测）
- V3: 工具权重进化（成功率/失败率/延迟/回滚惩罚）
- V4: 策略竞争进化（固定策略白名单，权重竞争，不自变结构）

## 设计约束

- 稳定第一：执行图仅来自固定模板，不运行时自生成结构
- 可观测：记录阶段、节点状态、工具执行指标
- 可回滚：工具与策略状态落盘前做 `*.last.json` 快照
- 不允许结构自变：策略和工具仅在既有白名单内调整权重

## 功能概览

- 任务规划：基于难度、能力与策略权重生成执行图
- 语义增强：检索历史相似案例增强 LLM 输入
- 偏离检测：结构检测 + embedding 相似度检测
- 执行调度：按节点运行工具，支持超时与权重选优
- 结果校验：任务相关性 + 对齐安全校验
- 评分反馈：任务得分、工具权重进化、策略权重进化
- 记忆管理：长时记忆写入、向量记忆写入、压缩

## 项目结构

```text
agent-os/
├─ index.ts
├─ src/
│  ├─ core/
│  ├─ planning/
│  ├─ execution/
│  ├─ validation/
│  ├─ scoring/
│  ├─ memory/
│  ├─ tools/
│  └─ utils/
├─ storage/
├─ dist/
└─ docs/
```

## 环境要求

- Node.js 20+
- npm 10+

## 快速开始

```bash
npm install
npm run dev -- "search quantum computing principles"
```

生产运行：

```bash
npm run build
npm start -- "Explain quantum computing"
```

## 数据文件

- `storage/memory.json`: 长时记忆
- `storage/vectorMemory.json`: 向量记忆
- `storage/tools.json`: 工具进化状态
- `storage/strategies.json`: 策略进化状态 + 记忆阈值

## 文档索引

- [架构说明](docs/ARCHITECTURE.md)
- [Git 协作规范](docs/GIT_WORKFLOW.md)

## 配置管理

项目配置已从代码常量抽离到根目录 [config.json](config.json)。

- 统一入口: [appConfig.ts](src/config/appConfig.ts)
- 读取方式: `getAppConfig()`
- 运行时重载: `reloadAppConfig()`

当前已配置化模块：

- `contextCircuit`（上下文熔断）
- `circuitBreaker`（工具/策略熔断）
- `toolWeights`（Wilson 防抖与冷却）
- `strategy`（策略权重与阈值）
- `memory.pipeline`（记忆审核规则）
- `memory.hygiene`（衰减与聚类）
- `models`（LLM/Embedding/Tokenizer 预留配置）

## OpenAI-Compatible 模型配置

你可以在 [config.json](config.json) 里把 `models.*.provider` 切换为 `openai_compatible`，并设置 `baseUrl`。

示例：

```json
{
  "models": {
    "llm": {
      "provider": "openai_compatible",
      "model": "gpt-4o-mini",
      "baseUrl": "https://your-openai-compatible-host/v1",
      "apiKeyEnv": "OPENAI_API_KEY"
    },
    "embedding": {
      "provider": "openai_compatible",
      "model": "text-embedding-3-small",
      "baseUrl": "https://your-openai-compatible-host/v1",
      "apiKeyEnv": "OPENAI_API_KEY"
    },
    "tokenizer": {
      "provider": "openai_compatible",
      "model": "gpt-4o-mini",
      "baseUrl": "https://your-openai-compatible-host/v1",
      "apiKeyEnv": "OPENAI_API_KEY"
    }
  }
}
```

说明：

- `llm` 默认调用 `POST {baseUrl}/chat/completions`
- `embedding` 默认调用 `POST {baseUrl}/embeddings`
- `tokenizer` 尝试调用 `POST {baseUrl}/tokenize`，若服务不支持会自动降级到本地 `simple` 估算
- API key 从 `apiKeyEnv` 指定的环境变量读取
