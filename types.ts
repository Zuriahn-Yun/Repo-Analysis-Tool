
export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string;
  html_url: string;
  stargazers_count: number;
  language: string;
  owner: {
    login: string;
    avatar_url: string;
  };
}

export interface FileNode {
  path: string;
  name: string;
  type: 'file' | 'dir';
  content?: string;
  size?: number;
  sha?: string;
}

export interface FileAnalysis {
  path: string;
  purpose: string;
  importance: string;
  functionality: string;
  connections: string[]; // paths of other files it connects to
}

export interface DeepFileAnalysis {
  explanation: string;
  keyFunctions: { name: string; description: string }[];
  usage: string;
  prosAndCons: string;
}

export interface CommitInfo {
  sha: string;
  author: {
    login: string;
    avatar_url: string;
  };
  message: string;
  date: string;
}

export interface AnalysisResult {
  files: FileAnalysis[];
  summary: string;
  architectureType: string;
}

export interface AuthState {
  token: string | null;
  user: {
    login: string;
    avatar_url: string;
  } | null;
}
