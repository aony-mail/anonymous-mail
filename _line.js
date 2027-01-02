// 新投稿通知。只傳提醒和後台連結，不把投稿內容送到 LINE。
export async function notifyLine(env) {
  try {
    const time = new Date().toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        to: env.LINE_TARGET_ID,
        messages: [{
          type: "text",
          text: `📮 有新投稿待審查\n${time}\nhttps://anonymous-mail.pages.dev/admin`,
        }],
      }),
    });
    if (!res.ok) console.error("LINE push failed", res.status, await res.text());
  } catch (err) {
    // 通知失敗不能影響投稿
    console.error("LINE push error", err);
  }
}
