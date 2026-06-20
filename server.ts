import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// Helper to initialize Gemini client lazily to avoid startup crashes if key is initially missing
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('GEMINI_API_KEY environment variable is required but missing. Please configure it in your Settings > Secrets panel.');
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set higher body payload limits to accommodate high-resolution base64 images
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // AI Slicing Endpoint
  app.post('/api/ai-slice', async (req, res): Promise<any> => {
    try {
      const { imageBase64, mimeType, filename, width, height } = req.body;

      if (!imageBase64) {
        return res.status(400).json({ error: 'Image data is required.' });
      }

      // Initialize Gemini safely
      const ai = getGeminiClient();

      // Clean the base64 string if it contains the data prefix
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

      const imagePart = {
        inlineData: {
          mimeType: mimeType || 'image/jpeg',
          data: cleanBase64,
        },
      };

      const promptText = `Analyze this image (named: "${filename || 'image'}"; dimensions: ${width || 'unknown'}x${height || 'unknown'}px). 
Determine the absolute best grid slicing configuration (rows and columns between 1 and 10) to split this image. 
Consider:
- Highlighting key focal areas or subjects (e.g., placing them perfectly inside specific grid squares).
- Maintaining balance, visual flow, symmetry, or the rule of thirds.
- Creating an engaging pattern for Instagram slides/grids, swipe panoramas, puzzle tiles, or creative mosaics.

Return a visual subdivision choice along with a cohesive story or caption sequence for each resulting tile (ordered sequentially from top-left, row-by-row, to bottom-right). Make sure the length of tileCaptions matches exactly (rows * cols).`;

      // Helper function to retry content generation on transient failures
      const generateContentWithRetry = async (params: any, retries = 3, initialDelay = 1000) => {
        let lastError = null;
        for (let attempt = 1; attempt <= retries; attempt++) {
          try {
            return await ai.models.generateContent(params);
          } catch (err: any) {
            lastError = err;
            const errStr = err?.message || '';
            const isTransient = errStr.includes('503') || errStr.toLowerCase().includes('unavailable') || errStr.includes('429');
            
            if (isTransient && attempt < retries) {
              const backoffDelay = initialDelay * Math.pow(2, attempt - 1);
              console.warn(`[GEMINI RETRY] Attempt ${attempt} failed due to high demand (503/429). Retrying in ${backoffDelay}ms...`);
              await new Promise((resolve) => setTimeout(resolve, backoffDelay));
              continue;
            }
            throw err;
          }
        }
        throw lastError;
      };

      const response = await generateContentWithRetry({
        model: 'gemini-3.5-flash',
        contents: [imagePart, { text: promptText }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rows: {
                type: Type.INTEGER,
                description: 'Recommended number of rows for grid subdivision (integer between 1 and 10).',
              },
              cols: {
                type: Type.INTEGER,
                description: 'Recommended number of columns for grid subdivision (integer between 1 and 10).',
              },
              explanation: {
                type: Type.STRING,
                description: 'A polished, articulate aesthetic justification explaining why this rows x cols grid layout was chosen and how it flatters the image composition.',
              },
              suggestedTitle: {
                type: Type.STRING,
                description: 'A catchy, stylish layout title for the resulting segmented series.',
              },
              tileCaptions: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                },
                description: 'An array of short, clever, and context-specific individual captions (one for each grid tile, ordered from top-to-bottom, left-to-right). This array MUST have exactly rows * cols elements.',
              },
            },
            required: ['rows', 'cols', 'explanation', 'suggestedTitle', 'tileCaptions'],
          },
        },
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error('Empty response received from Gemini.');
      }

      const recommendation = JSON.parse(responseText.trim());

      // Let's enforce that rows and columns stay in correct boundaries
      recommendation.rows = Math.max(1, Math.min(10, recommendation.rows || 3));
      recommendation.cols = Math.max(1, Math.min(10, recommendation.cols || 3));

      // Sanitize standard size
      const expectedCount = recommendation.rows * recommendation.cols;
      if (!Array.isArray(recommendation.tileCaptions)) {
        recommendation.tileCaptions = [];
      }
      if (recommendation.tileCaptions.length !== expectedCount) {
        // Correct length gap if model miscounted
        const temp = [...recommendation.tileCaptions];
        while (temp.length < expectedCount) {
          temp.push(`Tile #${temp.length + 1} of the grid`);
        }
        recommendation.tileCaptions = temp.slice(0, expectedCount);
      }

      return res.json(recommendation);
    } catch (error: any) {
      console.warn('AI Slicing Handled Exception (using smart fallback):', error);

      // Extract details about the error
      const errStr = error.message || '';
      const isHighDemand = errStr.includes('503') || errStr.toLowerCase().includes('unavailable') || errStr.includes('429');
      
      // Fast heuristic fallback to keep the app working gracefully
      const w = Number(req.body.width) || 1200;
      const h = Number(req.body.height) || 1200;
      const ratio = w / h;

      let recRows = 3;
      let recCols = 3;
      let explanation = '';
      let suggestedTitle = '';

      if (ratio > 1.8) {
        recRows = 1;
        recCols = 3;
        suggestedTitle = 'Panoramic Heuristic Panorama';
        explanation = `Analyzed file dimensions (${w}x${h}px) and ratio (${ratio.toFixed(2)}). An elegant 1×3 wide panoramic aspect ratio is applied to seamlessly split wide landscape structures.`;
      } else if (ratio < 0.65) {
        recRows = 3;
        recCols = 1;
        suggestedTitle = 'Monolithic Vertical Crop';
        explanation = `Analyzed file dimensions (${w}x${h}px) and ratio (${ratio.toFixed(2)}). An optimized 3×1 vertical aspect layout chosen to emphasize tall vertical lines and structural depth.`;
      } else if (ratio >= 1.25) {
        recRows = 2;
        recCols = 3;
        suggestedTitle = 'Cinema Thirds Multi-Grid';
        explanation = `Analyzed file dimensions (${w}x${h}px) and ratio (${ratio.toFixed(2)}). Applied rule-of-thirds standard geometry. A 2×3 widescreen layout creates cohesive, flowing Instagram pieces.`;
      } else {
        recRows = 3;
        recCols = 3;
        suggestedTitle = 'Symmetric Aesthetic Square';
        explanation = `Analyzed file dimensions (${w}x${h}px) and ratio (${ratio.toFixed(2)}). A 3×3 uniform block crop maintains centered subjects and creates a balanced grid puzzle layout.`;
      }

      const totalTiles = recRows * recCols;
      const tileCaptions = [];
      for (let i = 1; i <= totalTiles; i++) {
        tileCaptions.push(`Grid Element #${i} of ${suggestedTitle}`);
      }

      return res.json({
        rows: recRows,
        cols: recCols,
        explanation: explanation,
        suggestedTitle: suggestedTitle,
        tileCaptions: tileCaptions,
        isFallback: true,
        fallbackReason: isHighDemand ? 'high-demand' : 'general',
        originalErrorMessage: errStr || 'Connection issue'
      });
    }
  });

  // Client SPA Serving configuration
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server started. Listening on port ${PORT}`);
  });
}

startServer();
