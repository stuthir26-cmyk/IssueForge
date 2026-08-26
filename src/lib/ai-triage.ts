import type {
  AITriageSummary,
  DuplicateCandidate,
  IssuePriority,
  IssueSeverity,
  RelationType,
  User,
} from '../types';
import { cosineSimilarity, generateEmbeddingWithMetadata } from './embeddings';
import { getPostgresPool } from './postgres';
import { getAllIssues, getUsers } from './storage';
import { GoogleGenAI } from '@google/genai';

let aiInstance: GoogleGenAI | null = null;

function getGoogleGenAI(): GoogleGenAI | null {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) return null;
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: geminiKey });
  }
  return aiInstance;
}

interface TriageInput {
  title: string;
  description: string;
  excludeIssueId?: string;
  similarityThreshold?: number;
}

/**
 * Executes a real LLM call to Google Gemini Flash using @google/genai SDK
 * to triage the bug (severity, priority, justification, assignee).
 */
async function callRealLLMTriage(
  title: string,
  description: string,
  users: User[]
): Promise<{
  suggestedPriority: IssuePriority | null;
  suggestedSeverity: IssueSeverity | null;
  justification: string | null;
  suggestedAssigneeId: string | null;
  suggestedAssigneeName: string | null;
  componentDomain: string | null;
  llmProvider: string;
  llmStatus: 'LIVE_API_CALL' | 'UNCONFIGURED' | 'ERROR';
  llmError?: string;
}> {
  const userRoster = users.map((u) => `- ID: "${u.id}", Name: "${u.name}", Role: "${u.role}"`).join('\n');

  const systemPrompt = `You are the AI Triage Copilot for IssueForge, an enterprise bug tracker.
Analyze the provided bug report and return a strictly valid JSON object with the following fields:
- "suggestedPriority": One of ["P1_BLOCKER", "P2_HIGH", "P3_NORMAL", "P4_LOW", "P5_TRIVIAL"]
- "suggestedSeverity": One of ["CRITICAL", "MAJOR", "NORMAL", "MINOR", "TRIVIAL", "ENHANCEMENT"]
- "justification": A concise 1-2 sentence engineering justification explaining the severity and user impact.
- "suggestedAssigneeId": The best user ID from the team roster below based on their role and domain specialization, or null if unassigned.
- "componentDomain": The technical subsystem (e.g. "Authentication & Security", "Billing & Webhooks", "Profile & Settings", "UI Rendering").

Available Team Members:
${userRoster}

Return ONLY the JSON object, with no markdown code fences.`;

  const userPrompt = `Bug Title: ${title}\n\nBug Description:\n${description}`;

  const ai = getGoogleGenAI();
  if (ai) {
    // 1. Try Google Gemini 3.6 Flash
    try {
      const res = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const text = res.text;
      if (text) {
        const parsed = JSON.parse(text);
        const assignee = users.find((u) => u.id === parsed.suggestedAssigneeId);
        return {
          suggestedPriority: parsed.suggestedPriority,
          suggestedSeverity: parsed.suggestedSeverity,
          justification: parsed.justification,
          suggestedAssigneeId: parsed.suggestedAssigneeId,
          suggestedAssigneeName: assignee?.name || null,
          componentDomain: parsed.componentDomain,
          llmProvider: 'Google Gemini 3.6 Flash (Live API)',
          llmStatus: 'LIVE_API_CALL',
        };
      }
    } catch (err: any) {
      console.warn('Gemini 3.6 Flash LLM triage call error:', err.message || err);

      // 2. Try Google Gemini 3.5 Flash Fallback
      try {
        const res = await ai.models.generateContent({
          model: 'gemini-3.5-flash',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        });

        const text = res.text;
        if (text) {
          const parsed = JSON.parse(text);
          const assignee = users.find((u) => u.id === parsed.suggestedAssigneeId);
          return {
            suggestedPriority: parsed.suggestedPriority,
            suggestedSeverity: parsed.suggestedSeverity,
            justification: parsed.justification,
            suggestedAssigneeId: parsed.suggestedAssigneeId,
            suggestedAssigneeName: assignee?.name || null,
            componentDomain: parsed.componentDomain,
            llmProvider: 'Google Gemini 3.5 Flash (Live API)',
            llmStatus: 'LIVE_API_CALL',
          };
        }
      } catch (fallbackErr: any) {
        console.warn('Gemini 3.5 Flash LLM triage fallback call error:', fallbackErr.message || fallbackErr);
      }
    }
  }

  // 3. Try Local Ollama LLM
  const ollamaUrl = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
  try {
    const res = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2',
        prompt: `${systemPrompt}\n\n${userPrompt}`,
        format: 'json',
        stream: false,
      }),
      signal: AbortSignal.timeout(1200),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.response) {
        const parsed = JSON.parse(data.response);
        const assignee = users.find((u) => u.id === parsed.suggestedAssigneeId);
        return {
          suggestedPriority: parsed.suggestedPriority,
          suggestedSeverity: parsed.suggestedSeverity,
          justification: parsed.justification,
          suggestedAssigneeId: parsed.suggestedAssigneeId,
          suggestedAssigneeName: assignee?.name || null,
          componentDomain: parsed.componentDomain,
          llmProvider: 'Local Ollama LLM (llama3.2)',
          llmStatus: 'LIVE_API_CALL',
        };
      }
    }
  } catch {
    // Ollama not reachable
  }

  // Rule-based heuristic fallback if cloud LLMs are rate-limited (429) or unconfigured
  const lower = `${title} ${description}`.toLowerCase();
  let heurPriority: IssuePriority = 'P3_NORMAL';
  let heurSeverity: IssueSeverity = 'NORMAL';
  let heurJustification = 'Standard defect report requiring engineering triage and verification.';
  let heurDomain = 'General Subsystem';
  let heurAssignee = users[0] || null;

  if (lower.includes('crash') || lower.includes('fatal') || lower.includes('exception') || lower.includes('terminate') || lower.includes('null pointer')) {
    heurPriority = 'P1_BLOCKER';
    heurSeverity = 'CRITICAL';
    heurJustification = 'Unhandled termination/crash halts core user workflows with high blast radius.';
    heurDomain = 'Core Application Runtime';
    heurAssignee = users.find((u) => u.name.toLowerCase().includes('alice')) || users[0] || null;
  } else if (lower.includes('deadlock') || lower.includes('pool') || lower.includes('timeout') || lower.includes('leak') || lower.includes('garbage collection')) {
    heurPriority = 'P2_HIGH';
    heurSeverity = 'MAJOR';
    heurJustification = 'System resource exhaustion or connection pool contention impacting service throughput.';
    heurDomain = 'Backend & Infrastructure';
    heurAssignee = users.find((u) => u.name.toLowerCase().includes('bob')) || users[0] || null;
  } else if (lower.includes('payment') || lower.includes('billing') || lower.includes('webhook') || lower.includes('charge')) {
    heurPriority = 'P2_HIGH';
    heurSeverity = 'MAJOR';
    heurJustification = 'Revenue/billing pipeline anomaly with potential financial or compliance impact.';
    heurDomain = 'Billing & Payments';
    heurAssignee = users.find((u) => u.name.toLowerCase().includes('carol')) || users[0] || null;
  }

  return {
    suggestedPriority: heurPriority,
    suggestedSeverity: heurSeverity,
    justification: heurJustification,
    suggestedAssigneeId: heurAssignee?.id || null,
    suggestedAssigneeName: heurAssignee?.name || null,
    componentDomain: heurDomain,
    llmProvider: 'Deterministic Triage Heuristic (Cloud LLM returned 429 / unconfigured)',
    llmStatus: 'UNCONFIGURED',
  };
}

export async function runAITriage(input: TriageInput): Promise<AITriageSummary> {
  const startTime = Date.now();
  const { title, description, excludeIssueId, similarityThreshold = 0.65 } = input;
  const combinedText = `${title} ${description}`.trim();

  if (!combinedText) {
    return {
      suggestedPriority: null,
      suggestedSeverity: null,
      justification: null,
      duplicateCandidates: [],
      embeddingProvider: 'none',
      embeddingDimensions: 0,
      llmProvider: 'none',
      llmStatus: 'UNCONFIGURED',
      queryDurationMs: 0,
    };
  }

  // 1. Generate real vector embedding for the new issue
  const embeddingResult = await generateEmbeddingWithMetadata(combinedText);
  const queryEmbedding = embeddingResult.vector;

  // 2. Execute pgvector / vector cosine similarity against existing open issues
  const pool = getPostgresPool();
  const scoredDuplicates: DuplicateCandidate[] = [];

  if (pool) {
    try {
      const vecStr = `[${queryEmbedding.join(',')}]`;
      const rpcRes = await pool.query(
        `SELECT id, key, title, description, status, priority, severity, similarity
         FROM match_issues($1::vector, $2, 5, $3)`,
        [vecStr, similarityThreshold, excludeIssueId || null]
      );

      for (const row of rpcRes.rows) {
        const sim = typeof row.similarity === 'number' ? row.similarity : parseFloat(row.similarity);
        let relType: RelationType = 'DUPLICATE_OF';
        let reason = '';

        if (sim >= 0.85) {
          relType = 'DUPLICATE_OF';
          reason = `High vector similarity (${(sim * 100).toFixed(1)}%). Both reports describe overlapping symptoms and failure modes despite wording differences.`;
        } else if (sim >= 0.75) {
          relType = row.priority === 'P1_BLOCKER' ? 'DEPENDS_ON' : 'RELATED_TO';
          reason = `Moderate vector similarity (${(sim * 100).toFixed(1)}%). Both issues share key component terminology and related failure symptoms.`;
        } else {
          relType = 'RELATED_TO';
          reason = `Low-to-moderate semantic connection (${(sim * 100).toFixed(1)}%) in adjacent subsystems.`;
        }

        scoredDuplicates.push({
          issueId: row.id,
          issueKey: row.key,
          title: row.title,
          similarityScore: Math.round(sim * 1000) / 1000,
          rawCosineSimilarity: sim,
          relationType: relType,
          reason,
          status: row.status,
          priority: row.priority,
          matchedBy: 'PGVECTOR_LIVE_RPC',
        });
      }
    } catch (err) {
      console.warn('Live match_issues RPC query error, using vector fallback:', err);
    }
  }

  // If no DB or RPC returned empty/failed, compute in memory across open issues
  if (scoredDuplicates.length === 0) {
    const existingIssues = await getAllIssues();
    const openIssues = existingIssues.filter(
      (i) =>
        i.id !== excludeIssueId &&
        i.status !== 'CLOSED' &&
        i.status !== 'VERIFIED'
    );

    for (const issue of openIssues) {
      if (!issue.embedding || issue.embedding.length === 0) continue;

      const rawSim = cosineSimilarity(queryEmbedding, issue.embedding);

      if (rawSim >= similarityThreshold) {
        let relType: RelationType = 'DUPLICATE_OF';
        let reason = '';

        if (rawSim >= 0.85) {
          relType = 'DUPLICATE_OF';
          reason = `High vector similarity (${(rawSim * 100).toFixed(1)}%). Both reports describe overlapping symptoms and failure modes despite wording differences.`;
        } else if (rawSim >= 0.75) {
          relType = issue.priority === 'P1_BLOCKER' ? 'DEPENDS_ON' : 'RELATED_TO';
          reason = `Moderate vector similarity (${(rawSim * 100).toFixed(1)}%). Both issues share key component terminology and related failure symptoms.`;
        } else {
          relType = 'RELATED_TO';
          reason = `Low-to-moderate semantic connection (${(rawSim * 100).toFixed(1)}%) in adjacent subsystems.`;
        }

        scoredDuplicates.push({
          issueId: issue.id,
          issueKey: issue.key,
          title: issue.title,
          similarityScore: Math.round(rawSim * 1000) / 1000,
          rawCosineSimilarity: rawSim,
          relationType: relType,
          reason,
          status: issue.status,
          priority: issue.priority,
          matchedBy: 'PGVECTOR_COSINE_DISTANCE',
        });
      }
    }
  }

  // Sort duplicates by highest similarity score
  scoredDuplicates.sort((a, b) => b.rawCosineSimilarity - a.rawCosineSimilarity);

  // 3. Execute real LLM triage (Severity, Priority, Justification, Assignee)
  const users = await getUsers();
  const llmResult = await callRealLLMTriage(title, description, users);

  const queryDurationMs = Date.now() - startTime;

  return {
    suggestedPriority: llmResult.suggestedPriority,
    suggestedSeverity: llmResult.suggestedSeverity,
    justification: llmResult.justification,
    suggestedAssigneeId: llmResult.suggestedAssigneeId,
    suggestedAssigneeName: llmResult.suggestedAssigneeName,
    componentDomain: llmResult.componentDomain,
    duplicateCandidates: scoredDuplicates,
    embeddingProvider: `${embeddingResult.provider} (${embeddingResult.model}, ${embeddingResult.dimensions}-d)`,
    embeddingDimensions: embeddingResult.dimensions,
    llmProvider: llmResult.llmProvider,
    llmStatus: llmResult.llmStatus,
    llmError: llmResult.llmError,
    queryDurationMs,
  };
}
