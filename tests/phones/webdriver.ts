import { request } from 'node:http';

const [HOST, PORT] = ['127.0.0.1', 4723];

/** Gọi Appium. Không dùng fetch vì lần mở máy ảo đầu tiên lâu hơn hạn chờ của nó. */
export function call<T = unknown>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: object,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const text = body ? JSON.stringify(body) : '';
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(text),
    };
    const sent = request({ host: HOST, port: PORT, method, path, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        const { value } = JSON.parse(Buffer.concat(chunks).toString()) as { value: unknown };
        if ((response.statusCode ?? 500) < 400) {
          resolve(value as T);
          return;
        }
        const { error, message } = value as { error: string; message: string };
        reject(new Error(`${method} ${path}: ${error}. ${message.slice(0, 600)}`));
      });
    });
    sent.on('error', reject);
    sent.end(text);
  });
}
