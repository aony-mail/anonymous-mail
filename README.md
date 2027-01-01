# 匿名郵件

Cloudflare Pages + Pages Functions + D1 版本。首頁是匿名投稿表單，`/admin.html` 是管理員收稿頁。投稿資料只存在 Cloudflare D1，不會送到原本的 DuckDNS 伺服器。

## 部署

1. 在 Cloudflare Pages 建立專案並連結此 GitHub repository，Build command 留空，Build output directory 設為 `.`。
2. 建立 D1 database，名稱 `anonymous-mail`，執行 `schema.sql`。
3. 在 Pages 專案 Settings → Functions → D1 database bindings 新增 binding `DB`，選剛建立的資料庫。
4. 在 Settings → Variables and Secrets 設 `ADMIN_USER`、`ADMIN_PASSWORD`、`ADMIN_SESSION_SECRET`（後兩者設為 Secret）。
5. 推送 commit 後 Pages 會自動部署。網址由 Cloudflare Pages 提供。

免費方案有平台每日使用額度；圖片最多 2 MB，D1 免費儲存額度有限。不要把管理員密碼或 session secret 放進 GitHub。

## 帳號管理

用 `ADMIN_USER` 主帳號登入後台，展開「帳號管理」新增其他管理員。`admin_users` 資料表會自動建立。更換 `ADMIN_SESSION_SECRET` 後，新增帳號的密碼都要重設。
