import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json());

// Server-side AI assistant route
app.post('/api/chat', async (req: Request, res: Response): Promise<void> => {
  try {
    const { messages } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required' });
      return;
    }

    const systemMessage = messages.find((m: { role: string }) => m.role === 'system');
    const systemInstruction = systemMessage
      ? systemMessage.content
      : 'You are the EcoClass Assistant, an AI academic tutor and paperless learning companion for students.';

    const userMessages = messages.filter((m: { role: string }) => m.role !== 'system');
    const latestUserMessage = userMessages[userMessages.length - 1]?.content || '';

    // 1. Check for Gemini API key
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey) {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const prompt = `System Instructions: ${systemInstruction}\n\n` +
        userMessages.map((m: { role: string; content: string }) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`).join('\n') +
        `\nAssistant:`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
      });

      res.json({ reply: response.text });
      return;
    }

    // 2. Check for Groq API key
    const groqApiKey = process.env.GROQ_API_KEY;
    if (groqApiKey) {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages,
          temperature: 0.7,
          max_tokens: 1024,
        }),
      });

      const data = await groqRes.json();
      if (data.choices && data.choices[0]?.message?.content) {
        res.json({ reply: data.choices[0].message.content });
        return;
      }
    }

    // 3. Fallback academic tutor knowledge base when no API key is configured
    const lower = latestUserMessage.toLowerCase();
    let cannedReply = '';

    if (lower.includes('schedule') || lower.includes('time table') || lower.includes('study plan')) {
      cannedReply = `Here is a recommended 4-phase paperless study plan for today:

• 08:30 - 10:00: Deep Focus (Core STEM / Maths or Physics problem solving)
• 10:15 - 11:45: Concept Mastery (Digital textbook readings & rough notes)
• 13:00 - 14:30: Collaborative Review (Classnotes review & discussion forum)
• 15:00 - 16:30: Assignment Synthesis (Digital paperless submission & review)

Tip: Use the "Rough Notes" section in your sidebar to jot down quick summaries without wasting paper!`;
    } else if (lower.includes('summarize') || lower.includes('notes') || lower.includes('exam')) {
      cannedReply = `Key Exam Preparation & Paperless Revision Highlights:

1. Active Recall: Test your knowledge from memory before checking the digital textbook.
2. Conceptual Mapping: Connect key formulas and definitions inside your digital notebooks.
3. Spaced Repetition: Revisit chapters at 1-day, 3-day, and 7-day intervals.
4. Digital Submissions: Verify all pending coursework signatures prior to the examination window.`;
    } else if (lower.includes('explain') || lower.includes('topic')) {
      cannedReply = `I'm happy to help explain any academic concept!

Please specify the subject (e.g. Mathematics, Physics, Chemistry, Biology, Social Studies, English, Telugu, or Hindi) and the specific chapter or topic you would like to explore. I'll break it down with clear explanations, real-world examples, and key revision takeaways.`;
    } else {
      cannedReply = `Greetings! As your EcoClass Paperless Tutor, I'm here to assist with your coursework, chapter explanations, assignments, and exam revision across all your subjects.

Feel free to ask me to:
• Explain a complex concept or formula
• Generate a personalized study schedule
• Summarize notes for your upcoming tests
• Provide tips on organizing your paperless notebooks`;
    }

    res.json({ reply: cannedReply });
  } catch (error: unknown) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({ error: 'Failed to process AI chat request' });
  }
});

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', paperless: true, timestamp: new Date().toISOString() });
});

// Vite dev middleware or static serving in production
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EcoEd Paperless server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
