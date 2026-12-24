import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const MAX_BASE64_BYTES = 14 * 1024 * 1024; // ~10 MB raw file after base64 expansion
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const GEMINI_MODEL = 'gemini-helium';

interface AnalyzeRequestBody {
  fileName?: unknown;
  mimeType?: unknown;
  dataBase64?: unknown;
  existingSubjects?: unknown;
}

interface RawAiExamRow {
  subjectName?: string;
  examType?: string;
  examDate?: string;
  examTime?: string;
  shiftLabel?: string;
  syllabusScope?: string;
  confidence?: 'high' | 'medium' | 'low';
  notes?: string;
}

interface RawAiResponse {
  documentTitle?: string;
  exams?: RawAiExamRow[];
  warning?: string;
}

const DATESHEET_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    documentTitle: {
      type: 'string',
      description: 'Detected title or header of the exam datesheet, if present.',
    },
    exams: {
      type: 'array',
      description: 'All exam rows extracted from the uploaded datesheet.',
      items: {
        type: 'object',
        properties: {
          subjectName: {
            type: 'string',
            description: 'Subject or course name for the exam.',
          },
          examType: {
            type: 'string',
            description:
              'Exam name/type (e.g., Unit Test, Periodic / Monthly Test, Quarterly Exam, Half-Yearly / Mid-Term Exam, Pre-Board Exam, Yearly / Annual / Final Exam, Practical / Viva, or the exact custom name printed).',
          },
          examDate: {
            type: 'string',
            description:
              'Exam date normalized to YYYY-MM-DD when unambiguous, otherwise the exact raw date text or empty string if missing.',
          },
          examTime: {
            type: 'string',
            description: 'Start time in 24-hour HH:MM format if listed, otherwise empty string.',
          },
          shiftLabel: {
            type: 'string',
            description: 'Full time range or shift label (e.g., Morning Shift (09:00 AM - 12:00 PM)).',
          },
          syllabusScope: {
            type: 'string',
            description: 'Chapters, units, or syllabus notes listed for this exam, otherwise empty string.',
          },
          confidence: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description: 'Extraction confidence for this row based on legibility and date clarity.',
          },
          notes: {
            type: 'string',
            description: 'Optional ambiguity note if handwriting/print is blurry or date year is missing.',
          },
        },
        required: ['subjectName', 'examDate', 'confidence'],
      },
    },
    warning: {
      type: 'string',
      description: 'Optional document-level warning (e.g., blurry image, cropped edges, no dates found).',
    },
  },
  required: ['exams'],
};

function sanitizeHeaderString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractUpstreamErrorMessage(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : 'Unable to analyze datesheet.';
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message:
        'AI Vision key is invalid or unauthorized. Please check GEMINI_API_KEY in Settings > Secrets, or switch to Offline OCR / Local Parser.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'AI Vision quota is temporarily exhausted. You can retry shortly or switch to Offline OCR / Local Parser.',
    };
  }
  if (lower.includes('password') || lower.includes('encrypted')) {
    return {
      status: 422,
      message: 'This PDF appears to be password-protected. Please upload an unlocked copy.',
    };
  }
  return {
    status: 502,
    message: 'AI Vision analysis failed for this file. You can retry or switch to Offline OCR / Local Parser.',
  };
}

function isValidBase64Payload(data: string): boolean {
  if (!data || data.length > MAX_BASE64_BYTES) return false;
  return /^[A-Za-z0-9+/=\r\n]+$/.test(data);
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/datesheet/status', (_req: Request, res: Response) => {
    res.json({
      aiVisionAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/datesheet/analyze', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as AnalyzeRequestBody;
    const fileName = sanitizeHeaderString(body.fileName, 160) || 'datesheet';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.replace(/\s+/g, '') : '';

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        error: 'Unsupported file type for AI Vision scan. Upload a JPG, PNG, WEBP image or PDF document.',
      });
      return;
    }

    if (!isValidBase64Payload(dataBase64)) {
      res.status(400).json({
        error: 'File data is missing, malformed, or exceeds the 10 MB upload limit.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Vision is not configured on this server (missing GEMINI_API_KEY). Add it in Settings > Secrets or use Offline OCR / Local Parser.',
        code: 'AI_KEY_MISSING',
      });
      return;
    }

    const existingSubjects = Array.isArray(body.existingSubjects)
      ? body.existingSubjects
          .filter((item): item is string => typeof item === 'string')
          .map((s) => sanitizeHeaderString(s, 80))
          .filter(Boolean)
          .slice(0, 60)
      : [];

    const todayIso = new Date().toISOString().slice(0, 10);
    const subjectHint =
      existingSubjects.length > 0
        ? `Student's existing subjects for reference (match spelling when clearly the same subject): ${existingSubjects.join(', ')}.`
        : 'No existing subject list provided.';

    const promptText = [
      `Extract every exam schedule row from the attached datesheet file "${fileName}".`,
      `Today's date is ${todayIso}.`,
      subjectHint,
      'Normalize examDate to YYYY-MM-DD when the date is clear (if the year is omitted, infer the closest upcoming or matching academic year and note it in notes with medium confidence).',
      'Leave examDate empty and mark confidence "low" if a date is missing or unreadable—never invent fake dates.',
      'Capture examType from the header or row (e.g., Unit Test, Periodic / Monthly Test, Quarterly Exam, Half-Yearly / Mid-Term Exam, Pre-Board Exam, Yearly / Annual / Final Exam, Practical / Viva, or exact custom title).',
      'Include shiftLabel with the full time range if shown (e.g., "09:00 AM - 12:00 PM" or "Morning Shift"), and put 24-hour start time in examTime.',
      'Extract syllabusScope (chapters/topics/units) when present. If the document is blurry or not a datesheet, return an empty exams array and explain in warning.',
    ].join(' ');

    try {
      const contentBlock =
        mimeType === 'application/pdf'
          ? {
              type: 'document' as const,
              mime_type: 'application/pdf' as const,
              data: dataBase64,
            }
          : {
              type: 'image' as const,
              mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
              data: dataBase64,
            };

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction:
          'You are a careful academic document parser. Extract only exam schedule rows actually visible in the uploaded file and return valid JSON matching the requested schema.',
        input: [
          contentBlock,
          {
            type: 'text',
            text: promptText,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DATESHEET_EXTRACTION_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      let parsed: RawAiResponse;
      try {
        parsed = JSON.parse(rawText) as RawAiResponse;
      } catch {
        res.status(502).json({
          error: 'AI Vision returned an unexpected format. Please retry or use Offline OCR / Local Parser.',
        });
        return;
      }

      const exams = Array.isArray(parsed.exams) ? parsed.exams : [];
      res.json({
        engine: 'ai-vision',
        documentTitle: sanitizeHeaderString(parsed.documentTitle, 160),
        warning: sanitizeHeaderString(parsed.warning, 300),
        exams: exams.slice(0, 100).map((row) => ({
          subjectName: sanitizeHeaderString(row.subjectName, 120),
          examType: sanitizeHeaderString(row.examType, 120),
          examDate: sanitizeHeaderString(row.examDate, 40),
          examTime: sanitizeHeaderString(row.examTime, 16),
          shiftLabel: sanitizeHeaderString(row.shiftLabel, 120),
          syllabusScope: sanitizeHeaderString(row.syllabusScope, 400),
          confidence:
            row.confidence === 'high' || row.confidence === 'medium' || row.confidence === 'low'
              ? row.confidence
              : 'medium',
          notes: sanitizeHeaderString(row.notes, 200),
        })),
      });
    } catch (err) {
      const mapped = extractUpstreamErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use('/Study-Lab', express.static(distDir));
      app.use(express.static(distDir));
      app.get(/^(?!\/api\/).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`STUDY LABS server listening on http://${HOST}:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start STUDY LABS server:', err);
  process.exit(1);
});
