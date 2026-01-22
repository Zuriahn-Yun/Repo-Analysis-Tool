
import { GitHubRepo, FileNode, CommitInfo } from '../types';

export class GitHubService {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private async fetchGitHub(endpoint: string, options: RequestInit = {}) {
    const response = await fetch(`https://api.github.com${endpoint}`, {
      ...options,
      headers: {
        Authorization: `token ${this.token}`,
        Accept: 'application/vnd.github.v3+json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`GitHub API error: ${response.statusText}`);
    }

    return response.json();
  }

  async getUser() {
    return this.fetchGitHub('/user');
  }

  async getUserRepos(): Promise<GitHubRepo[]> {
    return this.fetchGitHub('/user/repos?sort=updated&per_page=100');
  }

  async getRepoContents(owner: string, repo: string, path: string = ''): Promise<FileNode[]> {
    return this.fetchGitHub(`/repos/${owner}/${repo}/contents/${path}`);
  }

  async getFileContent(owner: string, repo: string, path: string): Promise<string> {
    const data = await this.fetchGitHub(`/repos/${owner}/${repo}/contents/${path}`);
    if (data.encoding === 'base64') {
      return atob(data.content.replace(/\n/g, ''));
    }
    return '';
  }

  async getRepoCommits(owner: string, repo: string, path?: string): Promise<CommitInfo[]> {
    const endpoint = path 
      ? `/repos/${owner}/${repo}/commits?path=${encodeURIComponent(path)}`
      : `/repos/${owner}/${repo}/commits`;
    const data = await this.fetchGitHub(endpoint);
    return data.map((item: any) => ({
      sha: item.sha,
      author: {
        login: item.author?.login || 'unknown',
        avatar_url: item.author?.avatar_url || 'https://picsum.photos/40/40',
      },
      message: item.commit.message,
      date: item.commit.author.date,
    }));
  }

  async getFileContributors(owner: string, repo: string, path: string) {
    const commits = await this.getRepoCommits(owner, repo, path);
    const contributorsMap = new Map<string, { count: number; avatar: string }>();
    
    commits.forEach(c => {
      const current = contributorsMap.get(c.author.login) || { count: 0, avatar: c.author.avatar_url };
      contributorsMap.set(c.author.login, { count: current.count + 1, avatar: current.avatar });
    });

    return Array.from(contributorsMap.entries()).map(([login, data]) => ({
      login,
      ...data
    })).sort((a, b) => b.count - a.count);
  }
}
