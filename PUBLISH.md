# 发布到 npm 指南

## 发布前准备

### 1. 完善 package.json

确保以下字段已正确填写：

- `author`: 你的名字和邮箱（例如：`"Your Name <your.email@example.com>"`）
- `repository.url`: 你的 GitHub 仓库地址
- `bugs.url`: Issues 页面地址
- `homepage`: 项目主页地址

### 2. 检查包名是否可用

```bash
npm search opensandbox-mcp-server
```

如果包名已被占用，需要修改 `package.json` 中的 `name` 字段。

### 3. 确保代码已构建

```bash
npm run build
```

### 4. 检查将要发布的文件

```bash
npm pack --dry-run
```

这会显示将要打包的文件列表，确保只包含必要的文件（`dist/` 目录）。

## 发布步骤

### 1. 登录 npm

```bash
npm login
```

输入你的 npm 用户名、密码和邮箱。

### 2. 检查当前版本

```bash
npm version
```

### 3. 更新版本号（可选）

如果需要更新版本号：

```bash
# 补丁版本 (1.0.0 -> 1.0.1)
npm version patch

# 次要版本 (1.0.0 -> 1.1.0)
npm version minor

# 主要版本 (1.0.0 -> 2.0.0)
npm version major
```

这会自动更新 `package.json` 中的版本号并创建 git tag。

### 4. 发布到 npm

```bash
npm publish
```

如果是首次发布，可以使用：

```bash
npm publish --access public
```

### 5. 验证发布

发布后，可以通过以下方式验证：

```bash
# 查看包信息
npm view opensandbox-mcp-server

# 安装测试
npm install -g opensandbox-mcp-server
```

## 发布后

### 1. 创建 GitHub Release（可选）

如果使用 git，可以创建 release：

```bash
git push origin main --tags
```

然后在 GitHub 上创建对应的 Release。

### 2. 更新文档

确保 README.md 中的安装说明使用正确的包名。

## 常见问题

### 包名冲突

如果包名已被占用，需要：
1. 修改 `package.json` 中的 `name` 字段
2. 使用更具体的名称，例如：`@your-username/opensandbox-mcp-server`

### 发布失败：需要 2FA

如果启用了 2FA，需要使用 access token：

```bash
npm config set //registry.npmjs.org/:_authToken YOUR_TOKEN
```

### 撤销发布（24小时内）

```bash
npm unpublish opensandbox-mcp-server@1.0.0
```

注意：只能在发布后 24 小时内撤销。

## 后续更新

更新版本时：

1. 修改代码
2. 更新版本号：`npm version patch|minor|major`
3. 构建：`npm run build`
4. 发布：`npm publish`
