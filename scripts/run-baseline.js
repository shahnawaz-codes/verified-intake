const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

console.log("=== RUNNING PHASE 1 BASELINE EXTRACTOR (LIVE LLM) ===");

const googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const anthropicKey = process.env.ANTHROPIC_API_KEY;
const openaiKey = process.env.OPENAI_API_KEY;

if (!googleKey && !anthropicKey && !openaiKey) {
  console.error("ERROR: No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file.");
  process.exit(1);
}

const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { ChatAnthropic } = require('@langchain/anthropic');
const { ChatOpenAI } = require('@langchain/openai');
const { HumanMessage, SystemMessage } = require('@langchain/core/messages');

function getLLM() {
  if (googleKey) {
    const targetModel = 'gemini-3.5-flash-lite';
    return new ChatGoogleGenerativeAI({
      apiKey: googleKey,
      model: targetModel,
      temperature: 0
    });
  }
  if (anthropicKey) {
    return new ChatAnthropic({ apiKey: anthropicKey, modelName: 'claude-3-5-haiku-20241022', temperature: 0 });
  }
  if (openaiKey) {
    return new ChatOpenAI({ apiKey: openaiKey, modelName: 'gpt-4o-mini', temperature: 0 });
  }
  throw new Error("No API key available");
}

const SYSTEM_PROMPT = `You are an email parsing assistant. Extract structured CRM fields from inbound recruiting emails.
Return ONLY a JSON object with the following fields:
- contactName (string): Full name of the candidate or person referred.
- contactEmail (string): Email address of the candidate.
- roleOfInterest (string): The job title or role mentioned.
- source (string): Origin of the lead (e.g., "direct application", "referral", "recruiter outreach", "other").
- nextAction (string): Suggested next action ("schedule call", "add to pipeline", "needs-info", "reject").

Do not include any explanation or markdown formatting outside the JSON object.`;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function invokeWithRetry(llm, messages, retries = 5, initialDelayMs = 3000) {
  let attempt = 0;
  while (attempt < retries) {
    try {
      return await llm.invoke(messages);
    } catch (err) {
      if ((err.status === 429 || err.message?.includes("429") || err.message?.includes("Quota")) && attempt < retries - 1) {
        attempt++;
        const delay = initialDelayMs * Math.pow(2, attempt - 1);
        console.warn(`  ⚠️ [429 Rate Limit] Retrying attempt ${attempt}/${retries} in ${Math.round(delay / 1000)}s...`);
        await sleep(delay);
      } else {
        throw err;
      }
    }
  }
}

async function main() {
  const emailsPath = path.join(__dirname, '..', 'data', 'emails.json');
  const emails = JSON.parse(fs.readFileSync(emailsPath, 'utf-8'));
  const llm = getLLM();
  const results = [];

  for (let i = 0; i < emails.length; i++) {
    const item = emails[i];
    console.log(`[${i + 1}/${emails.length}] Processing ${item.id} via live LLM...`);

    const res = await invokeWithRetry(llm, [
      new SystemMessage(SYSTEM_PROMPT),
      new HumanMessage(`Email text:\n"""\n${item.rawText}\n"""`)
    ]);

    const content = typeof res.content === 'string' ? res.content : JSON.stringify(res.content);
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error(`[run-baseline] Failed to parse JSON response for ${item.id}: ${content}`);
    }

    const extractedFields = JSON.parse(jsonMatch[0]);
    results.push({
      emailId: item.id,
      rawText: item.rawText,
      extractedFields,
      rawResponse: content,
      timestamp: new Date().toISOString()
    });

    if (i < emails.length - 1 && googleKey) {
      await sleep(1000);
    }
  }

  const resultsDir = path.join(__dirname, '..', 'results');
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const outputPath = path.join(resultsDir, 'baseline_raw.json');
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n✓ Live Baseline raw output saved to ${outputPath}`);
}

main().catch(err => {
  console.error("Baseline run failed:", err);
  process.exit(1);
});
