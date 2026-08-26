import { GoogleGenAI } from '@google/genai';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

async function testTriageGeneration() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const ai = new GoogleGenAI({ apiKey });

  const systemPrompt = `You are the AI Triage Copilot for IssueForge, an enterprise bug tracker.
Analyze the provided bug report and return a strictly valid JSON object with the following fields:
- "suggestedPriority": One of ["P1_BLOCKER", "P2_HIGH", "P3_NORMAL", "P4_LOW", "P5_TRIVIAL"]
- "suggestedSeverity": One of ["CRITICAL", "MAJOR", "NORMAL", "MINOR", "TRIVIAL", "ENHANCEMENT"]
- "justification": A concise 1-2 sentence engineering justification explaining the severity and user impact.
- "suggestedAssigneeId": The best user ID from the team roster below based on their role and domain specialization, or null if unassigned.
- "componentDomain": The technical subsystem (e.g. "Authentication & Security", "Billing & Webhooks", "Profile & Settings", "UI Rendering").

Available Team Members:
- ID: "user_alice", Name: "Alice Chen", Role: "Lead Auth & Backend Engineer"
- ID: "user_bob", Name: "Bob Martinez", Role: "Triage Lead & API Specialist"
- ID: "user_carol", Name: "Carol Vance", Role: "Systems Architect & DevOps"
- ID: "user_dave", Name: "Dave Miller", Role: "QA & Reliability Engineer"

Return ONLY the JSON object, with no markdown code fences.`;

  const userPrompt = `Bug Title: Unexpected termination occurs while updating user profile\n\nBug Description:\nWhen clicking the Save button on the user settings page, the entire application throws an unhandled exception and exits.`;

  const res = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  console.log('Gemini 3.6 Flash Raw Text:');
  console.log(res.text);

  const parsed = JSON.parse(res.text);
  console.log('\nParsed JSON:');
  console.log(parsed);
}

testTriageGeneration().catch(console.error);
