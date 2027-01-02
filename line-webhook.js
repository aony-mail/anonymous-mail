// 路徑：/line-webhook。對機器人傳「id」，它會回覆要填進 LINE_TARGET_ID 的值。
export async function onRequestPost({ request, env }) {
  const body = await request.text();
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.LINE_CHANNEL_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  if (request.headers.get("x-line-signature") !== expected) {
    return new Response("bad signature", { status: 401 });
  }

  for (const event of JSON.parse(body).events) {
    if (event.type !== "message" || event.message.text?.trim().toLowerCase() !== "id") continue;
    const s = event.source;
    await fetch("https://api.line.me/v2/bot/message/reply", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        replyToken: event.replyToken,
        messages: [{ type: "text", text: s.groupId || s.roomId || s.userId }],
      }),
    });
  }
  return new Response("OK");
}
