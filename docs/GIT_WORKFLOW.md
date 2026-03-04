# Git 协作规范

## 初始化

```bash
git init
git add .
git commit -m "chore: initialize project"
```

## 分支策略

- `main`: 稳定分支，可随时发布
- `feature/<name>`: 新功能开发
- `fix/<name>`: 缺陷修复
- `docs/<name>`: 文档更新

## 提交规范（Conventional Commits）

提交标题格式：

```text
<type>: <summary>
```

常用 `type`：

- `feat`: 新功能
- `fix`: 缺陷修复
- `docs`: 文档变更
- `refactor`: 重构
- `test`: 测试相关
- `chore`: 构建/工程化/依赖

示例：

```text
feat: add interrupt hook for tool execution
fix: handle timeout failure in scheduler
docs: add architecture and git workflow guides
```

## 推荐工作流

1. 从 `main` 拉取最新代码
2. 创建功能分支
3. 小步提交，保证每次提交可通过构建
4. 提交前执行 `npm run build`
5. 合并前进行代码评审

## 标签与版本

建议采用语义化版本：`MAJOR.MINOR.PATCH`

- `MAJOR`: 不兼容变更
- `MINOR`: 向后兼容的新功能
- `PATCH`: 向后兼容的问题修复

发布示例：

```bash
git tag v0.1.0
git push origin v0.1.0
```

## 忽略规则

项目已配置 `.gitignore`，默认忽略：

- `node_modules/`
- `dist/`
- 运行时日志
- 系统临时文件
