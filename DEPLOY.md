# 部署说明

这个项目已经按静态站点方式配置好，可以直接部署到 `Vercel`。

## 推荐方式

1. 把当前项目上传到一个 GitHub 仓库。
2. 打开 [Vercel](https://vercel.com/) 并登录。
3. 选择 `Add New... -> Project`。
4. 导入你的 GitHub 仓库。
5. 构建配置保持默认即可：
   - Framework Preset: `Vite`
   - Install Command: `npm install`
   - Build Command: `npm run build`
   - Output Directory: `dist`
6. 点击 `Deploy`。
7. 部署完成后，Vercel 会生成一个公网链接，格式类似：
   - `https://your-project-name.vercel.app`

## 后续分享

- 这个 `vercel.app` 链接可以直接分享给朋友使用。
- 每次你把新代码推送到 GitHub，Vercel 会自动重新部署。

## 当前项目已包含

- `vercel.json`
- Vite 生产构建配置
- 前端静态资源输出目录 `dist`
