// 原本的程式在 _app.js，這裡只負責在投稿成功後通知 LINE
import { onRequest as app } from "./_app.js";
import { notifyLine } from "./_line.js";

export async function onRequest(context) {
  const { request } = context;
  const res = await app(context);
  if (request.method === "POST" && new URL(request.url).pathname === "/api/submissions" && res.status === 201) {
    context.waitUntil(notifyLine(context.env));
  }
  return res;
}
