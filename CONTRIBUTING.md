# Contributing

## 开发前准备

```bash
npm install
npm run build
```

## 开发流程

1. 基于 `main` 创建分支：`feature/*`、`fix/*` 或 `docs/*`
2. 完成修改后本地执行：`npm run build`
3. 提交信息遵循 Conventional Commits
4. 发起合并请求并附上变更说明

## 代码约定

- 使用 TypeScript 严格模式
- 新增模块优先放在 `src/` 对应域目录
- 新增工具必须继承 `BaseTool` 并注册到 `registry`
- 变更存储结构时同步更新 `docs/ARCHITECTURE.md`

## 文档维护

以下场景必须更新文档：

- 新增或删除模块
- 执行流程变更
- Git 工作流或发布规范调整
