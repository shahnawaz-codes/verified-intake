const dotenv = require('dotenv');
dotenv.config();

const googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;

if (!googleKey) {
  console.error("No GOOGLE_API_KEY found in .env");
  process.exit(1);
}

async function listModels() {
  console.log("Listing available models from Google AI Studio API...");
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${googleKey}`);
    const data = await response.json();
    if (data.models) {
      const modelNames = data.models.map(m => m.name.replace('models/', ''));
      console.log("✓ Available models:", modelNames.filter(m => m.includes('gemini')));
    } else {
      console.log("API response:", data);
    }
  } catch (err) {
    console.error("Error listing models:", err);
  }
}

listModels();
