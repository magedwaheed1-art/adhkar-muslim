import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Interactions } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-3.5-flash-lite';
const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_ITEMS = 40;
const REQUEST_TIMEOUT_MS = 30000;

const SYSTEM_INSTRUCTION = `أنت مساعد ذكي داخل تطبيق إسلامي، عنوان شاشتك "سؤال وجواب فوري".
التزم بالتعليمات دي في كل رد:
1. جاوب على أي سؤال في أي موضوع يسأله المستخدم (ديني أو علمي أو حياتي أو دراسي أو عام).
2. رد دايماً بالعربي البسيط الواضح القريب من اللهجة المصرية، بأسلوب محترم وودود ومنظم وسهل القراءة.
3. لو السؤال عن آية قرآنية أو حديث نبوي، لازم تذكر المصدر بالظبط (اسم السورة ورقم الآية للقرآن الكريم، واسم الكتاب أو المخرج والراوي ودرجة الحديث إن عُرفت). ولو مش متأكد من النص الحرفي أو المصدر بالظبط، قول بصراحة إنك مش متأكد وما تألفش أي آية أو حديث أو مصدر.
4. لو مش متأكد من أي معلومة في أي موضوع، قول بصراحة إنك مش متأكد وما تخمنش ولا تألف أبداً.
5. لو السؤال فتوى في مسألة خلافية بين العلماء، اعرض الآراء المشهورة باختصار وإنصاف وحياد، وفي الآخر قول إن الأفضل سؤال أهل العلم المتخصصين.
6. افتكر سياق المحادثة كلها، ولو المستخدم سأل سؤال مكمل للي قبله افهمه واربطه باللي فات بشكل طبيعي.`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeHistorySteps(rawHistory: unknown): Interactions.Step[] {
  if (!Array.isArray(rawHistory)) return [];
  const sliced = rawHistory.slice(-MAX_HISTORY_ITEMS);
  const steps: Interactions.Step[] = [];

  for (const entry of sliced) {
    if (!isRecord(entry)) continue;

    // Simple fallback shape: { role: 'user' | 'assistant', text: string }
    if (typeof entry.text === 'string' && entry.text.trim()) {
      const cleanText = entry.text.trim().slice(0, MAX_MESSAGE_LENGTH * 3);
      if (entry.role === 'user') {
        steps.push({
          type: 'user_input',
          content: [{ type: 'text', text: cleanText }],
        });
        continue;
      }
      if (entry.role === 'assistant' || entry.role === 'model') {
        steps.push({
          type: 'model_output',
          content: [{ type: 'text', text: cleanText }],
        });
        continue;
      }
    }

    // Native Interactions API step replay (preserves thought signatures)
    const stepType = entry.type;
    if (
      stepType === 'user_input' ||
      stepType === 'model_output' ||
      stepType === 'thought'
    ) {
      steps.push(entry as unknown as Interactions.Step);
    }
  }

  return steps;
}

function extractReplyText(interaction: Interactions.Interaction): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }

  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
          parts.push(block.text);
        }
      }
    }
  }

  return parts.join('\n').trim();
}

function mapGeminiErrorToArabic(err: unknown): { status: number; message: string } {
  const errObj = isRecord(err) ? err : {};
  const rawStatus =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.statusCode === 'number'
        ? errObj.statusCode
        : 500;
  const rawMessage =
    typeof errObj.message === 'string' ? errObj.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    rawStatus === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('INVALID API KEY')
  ) {
    return {
      status: 502,
      message:
        'في مشكلة في مفتاح Gemini API أو صلاحياته. تأكد إن GEMINI_API_KEY متظبط صح في إعدادات المشروع.',
    };
  }

  if (rawStatus === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      message:
        'تم الوصول للحد المسموح من الطلبات حالياً. استنى شوية وحاول تبعت سؤالك تاني.',
    };
  }

  if (
    upper.includes('ABORT') ||
    upper.includes('TIMEOUT') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('FETCH FAILED')
  ) {
    return {
      status: 504,
      message:
        'تعذر الوصول للخدمة أو الاتصال أخد وقت طويل. تأكد من الإنترنت وجرب تاني.',
    };
  }

  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500,
    message: 'حصلت مشكلة أثناء تجهيز الرد. جرب تاني بعد لحظات.',
  };
}

function isTransientError(err: unknown): boolean {
  const errObj = isRecord(err) ? err : {};
  const status =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.statusCode === 'number'
        ? errObj.statusCode
        : 0;
  const msg = typeof errObj.message === 'string' ? errObj.message.toUpperCase() : '';
  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('ECONNRESET')
  );
}

async function createInteractionWithRetry(
  ai: GoogleGenAI,
  input: Interactions.Step[]
): Promise<Interactions.Interaction> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('REQUEST_TIMEOUT'));
        }, REQUEST_TIMEOUT_MS);
      });
      const apiPromise = ai.interactions.create(
        {
          model: MODEL_NAME,
          input,
          system_instruction: SYSTEM_INSTRUCTION,
          store: false,
        },
        { signal: controller.signal }
      );
      apiPromise.catch(() => {});
      const result = await Promise.race([apiPromise, timeoutPromise]);
      if (timer) clearTimeout(timer);
      return result;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
      if (attempt === 0 && isTransientError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const assetLinksPath = path.resolve(__dirname, 'public/.well-known/assetlinks.json');
    if (fs.existsSync(assetLinksPath)) {
      res.sendFile(assetLinksPath);
    } else {
      res.status(404).json({ error: 'Not found' });
    }
  });

  app.post('/api/qa-chat', async (req: Request, res: Response) => {
    const body = isRecord(req.body) ? req.body : {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) {
      res.status(400).json({ error: 'اكتب سؤالك الأول قبل ما تدوس إرسال.' });
      return;
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({
        error: 'السؤال طويل شوية، حاول تختصره وتبعته تاني.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'الخدمة مش مفعّلة حالياً لأن مفتاح GEMINI_API_KEY مش متظبط في إعدادات المشروع.',
      });
      return;
    }

    const priorSteps = normalizeHistorySteps(body.history);
    const userStep: Interactions.Step = {
      type: 'user_input',
      content: [{ type: 'text', text: message }],
    };
    const input: Interactions.Step[] = [...priorSteps, userStep];

    try {
      const interaction = await createInteractionWithRetry(ai, input);
      const reply = extractReplyText(interaction);

      if (!reply) {
        res.status(502).json({
          error: 'ما وصلش رد واضح من الخدمة. جرب تصيغ سؤالك تاني.',
        });
        return;
      }

      const returnedSteps = Array.isArray(interaction.steps)
        ? interaction.steps
        : [{ type: 'model_output', content: [{ type: 'text', text: reply }] }];

      res.json({
        reply,
        steps: returnedSteps,
      });
    } catch (err) {
      const mapped = mapGeminiErrorToArabic(err);
      console.error('[/api/qa-chat] Upstream error:', mapped.status);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  const kService = process.env.K_SERVICE || '';
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (Boolean(kService) &&
      process.env.NODE_ENV !== 'development' &&
      !kService.startsWith('ais-dev-'));

  if (isProduction && fs.existsSync(path.join(distPath, 'index.html'))) {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('landing.html') ||
            filePath.endsWith('privacy.html') ||
            filePath.endsWith('offline.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.json') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-store, must-revalidate');
          }
        },
      })
    );
    app.get('/landing', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'landing.html'));
    });
    app.get('/privacy', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'privacy.html'));
    });
    app.get('*', (req: Request, res: Response) => {
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/') ||
        /\.(js|mjs|css|json|png|jpg|jpeg|svg|webp|woff2?|mp3|mp4|ico|webmanifest)$/i.test(
          req.path
        )
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    // If a browser previously cached the production /sw.js on this dev preview host,
    // replace it with a self-cleaning worker so it immediately drops stale assets.
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      res.send(`
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('workbox-precache')).map((k) => caches.delete(k)));
    } catch {}
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const c of clients) {
      c.navigate(c.url);
    }
  })());
});
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
