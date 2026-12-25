# 免费额度与次数包 V1 设计

日期：2026-12-09（Asia/Shanghai）  
状态：用户已同意方案；本轮实现次数账本、新免费额度与微信 Native 支付。微信支付须用真实商户凭据验证后才能宣称可用；Stripe Checkout 代码已于 2026-12-25 实现，同样须用真实账户验证。  
关联：[产品规格](product-spec-v2.md)、[当前状态](current-status.md)

## 1. 背景

生成一张图约 US$0.058（gpt-image-2.5，quality high），此前每个账号每天免费 6 次、长期免费、无付费入口，竞品普遍只给 1–5 次一次性额度并靠次数包或订阅覆盖成本。目前用户主要在中国，先接微信支付，再接 Stripe。

## 2. 免费额度

| 项目 | 规则 |
| --- | --- |
| 新账号赠送 | 3 次生成，一次性，不过期；首次读写额度时发放，现有账号同样补发 |
| 每日免费 | 每天 1 次，北京时间零点重置，当天不用作废 |
| 发型分析 | 每天 3 次，失败也计次（单次成本很低，避免可被滥用的返还接口） |
| 指南、下载、分享 | 继续免费 |

消耗顺序：每日免费 → 赠送 → 购买。试发型、参考图换发型、侧面生成各消耗 1 次。

失败返还：生成失败自动退回对应来源的次数。每日免费只在同一天内退回。成功结算后的预留不能再退回（侧面生成在保存结果时结算）。

> 2026-12-25 起预览改用 medium 画质，实测每张约 US$0.025（约 ¥0.17），每日 1 次的前提已满足。发型和妆容各实测一张，经用户确认；其他类型上线后看用户画质反馈。

## 3. 次数包

| 商品 ID | 名称 | 价格 | 次数 |
| --- | --- | --- | --- |
| `cny_starter` | 尝鲜包 | ¥9.9 | 12 |
| `cny_popular` | 推荐包 | ¥19.9 | 30 |
| `cny_season` | 换发季 | ¥39.9 | 70 |

Stripe（美元）：`usd_starter` $4.99 / 30 次、`usd_popular` $9.99 / 70 次、`usd_season` $19.99 / 160 次。

- 商品与价格只在服务端 `shared/credits.ts` 定义，下单只接受商品 ID。
- 购买次数有效期 365 天；每次新购买把全部已购次数的有效期顺延到购买后 365 天。赠送次数不过期。
- 不退款（2026-12-25 用户决定，取代原来的“未使用 7 天内可退”），法律另有规定的除外。未到账或重复扣款须更正；确需退款时人工在支付平台处理。
- 不做订阅；以后视转化数据考虑不自动续费的月卡。

## 4. 数据模型（Convex）

- `creditBalances`：每个用户一行，`gift`、`paid`、`paidExpiresAt`。没有这一行表示尚未发放新人赠送。
- `creditTransactions`：只追加的流水，`bucket`（daily / gift / paid）、`amount`（正负）、`reason`（welcome / generation / refund / purchase / expire）、关联生成或订单、`dayStart`、`refundedAt`、`settledAt`、`idempotencyKey`。
- `generationQuotas`：沿用，`used` 为当天免费已用次数，新增 `analysisUsed`。
- `generations.creditEntryId`：本次生成扣次数的流水，用于失败返还。
- `orders`：渠道、`outTradeNo`、商品、金额（分）、币种、次数、状态（pending / paid）、微信交易号、支付时间、过期时间。账号删除时：未支付订单删除；已支付订单解除用户关联后保留，用于对账与退款。

扣次数与生成记录在同一个 Convex 事务里完成，并发请求不会超扣。

## 5. 微信支付（API v3，Native 扫码）

沿用 freesavevideo 项目已上线验证的做法（商户私钥签名、平台证书验签、APIv3 密钥 AES-256-GCM 解密）。

1. `POST /api/payments/wechat/native`：登录用户提交商品 ID → Convex 建 pending 订单（每人每小时最多 10 笔）→ 调 `/v3/pay/transactions/native`（`time_expire` 2 小时）→ 返回二维码 SVG 与订单号。
2. `POST /api/payments/wechat/notify`：验签 → 解密 → 核对商户号与 AppID → `trade_state = SUCCESS` 时把交易号、金额、币种用 HMAC 签名后交给 Convex `payments.fulfill`。
3. `GET /api/payments/orders/[outTradeNo]?sync=1`：前端每 3 秒轮询；仍未支付时主动向微信查单，防止通知延迟。
4. `payments.fulfill` 幂等：订单已支付直接返回；金额或币种不符则不发放并返回 `AMOUNT_MISMATCH`；发放流水用 `order:<id>` 去重。

V1 只做 Native 扫码。微信内打开网页（JSAPI，需要服务号 openid）和手机浏览器 H5 支付后续再评估。

环境变量（只放 `.env.local` 和 Vercel）：`WECHATPAY_MCH_ID`、`WECHATPAY_APP_ID`、`WECHATPAY_SERIAL_NO`、`WECHATPAY_API_V3_KEY`、`WECHATPAY_PRIVATE_KEY`（PEM 原文）或 `WECHATPAY_PRIVATE_KEY_PATH`、`WECHATPAY_NOTIFY_URL`（默认 `https://newself.cc/api/payments/wechat/notify`）。Convex 端复用 `SHARING_SIGNING_SECRET` 验证发放签名。

## 6. Stripe（托管 Checkout，一次性付款）

1. `POST /api/payments/stripe/checkout`：登录用户提交商品 ID → Convex 建 pending 订单 → 创建 Checkout Session（2 小时过期，`client_reference_id` 为订单号，开启 Adaptive Pricing，买家可选当地货币，换汇费由买家承担；Session 的 `amount_total` 和 `currency` 仍为美元，按标价核对）→ 保存 Session ID → 浏览器跳转到 Stripe。
2. `POST /api/payments/stripe/webhook`：用原始请求体验签；处理 `checkout.session.completed` 和 `checkout.session.async_payment_succeeded`，仅在 `payment_status = paid` 且 `metadata.app = newself` 时走同一个 `payments.fulfill`。
3. 付款后返回 `/pricing?order=<订单号>`，页面轮询订单接口；webhook 延迟时用 Session ID 主动查询 Stripe。

环境变量：`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`。两个都设置后价格页才显示银行卡支付；英文默认银行卡，中文默认微信支付，可切换。支付方式（Apple Pay、Google Pay 等）在 Stripe 后台管理。退款在 Stripe 后台人工处理，网站不会自动扣回次数。后台收入按人民币和美元分别统计。

## 7. 验收

- 新账号：3 次赠送 + 每日 1 次；用完返回 402 `NO_GENERATION_CREDITS` 并引导购买。
- 失败返还、侧面生成结算后不可退回、并发不超扣。
- 分析每天第 4 次返回 429 `DAILY_ANALYSIS_LIMIT`。
- 支付：真实商户号下单、扫码、通知、查单补发、重复通知不重复发放、金额不符不发放。
- 账号删除后已支付订单匿名保留。
