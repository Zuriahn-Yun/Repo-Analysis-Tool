
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult, FileNode, DeepFileAnalysis, CommitInfo } from "../types";

export interface FolderAnalysis {
  purpose: string;
  significance: string;
  keyFilesDescription: { name: string; role: string }[];
}

export interface FeatureSearchResponse {
  explanation: string;
  relevantFiles: { path: string; reason: string }[];
  logicFlow: string;
}

export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  }

  async analyzeRepository(
    repoName: string, 
    fileStructure: FileNode[], 
    keyFilesContent: Record<string, string>
  ): Promise<AnalysisResult> {
    const fileList = fileStructure.map(f => `${f.path} (${f.type})`).join('\n');
    const snippets = Object.entries(keyFilesContent)
      .map(([path, content]) => `FILE: ${path}\nCONTENT:\n${content.substring(0, 1500)}`)
      .join('\n\n---\n\n');

    const prompt = `
      Analyze the GitHub repository: ${repoName}.
      
      STRUCTURE:
      ${fileList}

      SNIPPETS:
      ${snippets}

      1. Explain what significant files do.
      2. Identify connections (imports/calls).
      3. Explain importance.
      4. Summarize architecture.
      Respond ONLY with JSON.
    `;

    const response = await this.ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            architectureType: { type: Type.STRING },
            files: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  path: { type: Type.STRING },
                  purpose: { type: Type.STRING },
                  importance: { type: Type.STRING },
                  functionality: { type: Type.STRING },
                  connections: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["path", "purpose", "importance", "functionality", "connections"]
              }
            }
          },
          required: ["summary", "architectureType", "files"]
        }
      }
    });

    return JSON.parse(response.text || '{}') as AnalysisResult;
  }

  async findFeature(query: string, repoName: string, fileStructure: FileNode[], repoSummary: string): Promise<FeatureSearchResponse> {
    const fileList = fileStructure.map(f => `${f.path} (${f.type})`).join('\n');
    const prompt = `
      Repository: ${repoName}
      Global Summary: ${repoSummary}
      
      User is looking for a feature/logic described as: "${query}"

      Tasks:
      1. Explain where in the repo this feature is likely implemented.
      2. List the specific files involved and why each is relevant.
      3. Describe the logic flow for this feature (e.g., from UI component to API call to backend).

      STRUCTURE:
      ${fileList}

      Respond ONLY with JSON.
    `;

    const response = await this.ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: { type: Type.STRING },
            relevantFiles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  path: { type: Type.STRING },
                  reason: { type: Type.STRING }
                },
                required: ["path", "reason"]
              }
            },
            logicFlow: { type: Type.STRING }
          },
          required: ["explanation", "relevantFiles", "logicFlow"]
        }
      }
    });

    return JSON.parse(response.text || '{}') as FeatureSearchResponse;
  }

  async analyzeFolder(path: string, contents: FileNode[]): Promise<FolderAnalysis> {
    const items = contents.map(f => `- ${f.name} (${f.type})`).join('\n');
    const prompt = `
      Analyze the purpose of this folder: "${path || 'root'}".
      Here are the items inside:
      ${items}

      Tasks:
      1. What is the primary purpose of this folder?
      2. Why is this folder significant to the project's overall structure?
      3. Briefly describe the role of the most important files listed above.

      Respond ONLY with JSON.
    `;

    const response = await this.ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            purpose: { type: Type.STRING },
            significance: { type: Type.STRING },
            keyFilesDescription: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING }
                },
                required: ["name", "role"]
              }
            }
          },
          required: ["purpose", "significance", "keyFilesDescription"]
        }
      }
    });

    return JSON.parse(response.text || '{}') as FolderAnalysis;
  }

  async analyzeFileDeeply(path: string, content: string, commitHistory: CommitInfo[]): Promise<DeepFileAnalysis> {
    const historyText = commitHistory.map(c => `${c.author.login}: ${c.message}`).join('\n');
    const prompt = `
      Provide a deep dive explanation for the file at path: ${path}.
      
      FILE CONTENT:
      \`\`\`
      ${content.substring(0, 8000)}
      \`\`\`

      COMMIT HISTORY FOR THIS FILE:
      ${historyText}

      Tasks:
      1. Detailed explanation of what the code does.
      2. List key functions/components and their role.
      3. Based on the commit history and code, identify who (which author) is likely responsible for the main logic or specific lines/sections.
      4. Explain how this file is used in a typical project.
      5. List pros and cons or potential risks of this implementation.
      
      Respond ONLY with JSON.
    `;

    const response = await this.ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: { type: Type.STRING },
            keyFunctions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING }
                },
                required: ["name", "description"]
              }
            },
            usage: { type: Type.STRING },
            prosAndCons: { type: Type.STRING }
          },
          required: ["explanation", "keyFunctions", "usage", "prosAndCons"]
        }
      }
    });

    return JSON.parse(response.text || '{}') as DeepFileAnalysis;
  }
}
