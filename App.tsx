
import React, { useState, useEffect, useMemo } from 'react';
import { GitHubService } from './services/githubService';
import { GeminiService, FolderAnalysis } from './services/geminiService';
import { AuthState, GitHubRepo, FileNode, AnalysisResult, CommitInfo, DeepFileAnalysis } from './types';
import ConnectionGraph from './components/ConnectionGraph';

const App: React.FC = () => {
  const [auth, setAuth] = useState<AuthState>({ token: localStorage.getItem('gh_token'), user: null });
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("Initializing analyzer...");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [commits, setCommits] = useState<CommitInfo[]>([]);
  const [currentFiles, setCurrentFiles] = useState<FileNode[]>([]);
  const [pathHistory, setPathHistory] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'architecture' | 'files' | 'commits' | 'explorer'>('architecture');
  
  // Repo list loading state
  const [analyzingRepoId, setAnalyzingRepoId] = useState<number | null>(null);

  // Explorer search & loading state
  const [explorerSearch, setExplorerSearch] = useState("");
  const [isFolderNavigating, setIsFolderNavigating] = useState(false);
  
  // Explorer view state
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [fileAnalysis, setFileAnalysis] = useState<DeepFileAnalysis | null>(null);
  const [folderAnalysis, setFolderAnalysis] = useState<FolderAnalysis | null>(null);
  const [fileCommits, setFileCommits] = useState<CommitInfo[]>([]);
  const [explorerLoading, setExplorerLoading] = useState(false);

  const githubService = auth.token ? new GitHubService(auth.token) : null;
  const geminiService = new GeminiService();

  const loadingMessages = [
    "Fetching repository structural data...",
    "Scanning source code for patterns...",
    "Gemini is mapping file dependencies...",
    "Identifying key architectural components...",
    "Analyzing contributor impact...",
    "Generating visual dependency graph..."
  ];

  useEffect(() => {
    let interval: any;
    if (loading) {
      interval = setInterval(() => {
        setLoadingMessage(loadingMessages[Math.floor(Math.random() * loadingMessages.length)]);
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    if (githubService) {
      githubService.getUser()
        .then(user => setAuth(prev => ({ ...prev, user })))
        .catch(() => {
          localStorage.removeItem('gh_token');
          setAuth({ token: null, user: null });
        });

      githubService.getUserRepos()
        .then(setRepos)
        .catch(() => setError("Failed to fetch repositories."));
    }
  }, [auth.token]);

  const filteredFiles = useMemo(() => {
    if (!explorerSearch) return currentFiles;
    const term = explorerSearch.toLowerCase();
    return currentFiles.filter(f => f.name.toLowerCase().includes(term));
  }, [currentFiles, explorerSearch]);

  const analyzeFolder = async (path: string, contents: FileNode[]) => {
    setExplorerLoading(true);
    try {
      const result = await geminiService.analyzeFolder(path, contents);
      setFolderAnalysis(result);
    } catch (err) {
      console.error("Folder analysis failed", err);
    } finally {
      setExplorerLoading(false);
    }
  };

  const navigateToFolder = async (path: string) => {
    if (!githubService || !selectedRepo) return;
    setIsFolderNavigating(true);
    setSelectedFile(null);
    setExplorerSearch(""); // Reset search on navigate
    try {
      const contents = await githubService.getRepoContents(selectedRepo.owner.login, selectedRepo.name, path);
      const fileArray = Array.isArray(contents) ? contents : [contents];
      setCurrentFiles(fileArray);
      setPathHistory(path ? path.split('/') : []);
      await analyzeFolder(path, fileArray);
    } catch (err) {
      setError("Failed to open folder.");
    } finally {
      setIsFolderNavigating(false);
    }
  };

  const handleDeepFileAnalysis = async (file: FileNode) => {
    if (!githubService || !selectedRepo) return;
    setSelectedFile(file);
    setExplorerLoading(true);
    setFileAnalysis(null);
    setFileCommits([]);
    setFolderAnalysis(null);
    
    try {
      const [content, history] = await Promise.all([
        githubService.getFileContent(selectedRepo.owner.login, selectedRepo.name, file.path),
        githubService.getRepoCommits(selectedRepo.owner.login, selectedRepo.name, file.path)
      ]);
      setFileCommits(history);
      const analysis = await geminiService.analyzeFileDeeply(file.path, content);
      setFileAnalysis(analysis);
    } catch (err) {
      console.error(err);
    } finally {
      setExplorerLoading(false);
    }
  };

  const analyzeRepo = async (repo: GitHubRepo) => {
    if (!githubService) return;
    setLoading(true);
    setAnalyzingRepoId(repo.id);
    setError(null);
    setSelectedRepo(repo);
    setAnalysis(null);
    setSelectedFile(null);
    setFolderAnalysis(null);
    setPathHistory([]);
    setActiveTab('architecture');

    try {
      setLoadingMessage("Fetching root contents...");
      const contents = await githubService.getRepoContents(repo.owner.login, repo.name);
      setCurrentFiles(contents);

      setLoadingMessage("Downloading recent commits...");
      const recentCommits = await githubService.getRepoCommits(repo.owner.login, repo.name);
      setCommits(recentCommits);

      setLoadingMessage("Performing structural AI analysis...");
      const keyFiles = contents
        .filter(f => f.type === 'file' && (f.name.match(/\.(ts|js|py|go|rs|tsx|jsx|json)$/) || f.name === 'README.md'))
        .slice(0, 10);

      const fileContents: Record<string, string> = {};
      for (const file of keyFiles) {
        const content = await githubService.getFileContent(repo.owner.login, repo.name, file.path);
        fileContents[file.path] = content;
      }

      const result = await geminiService.analyzeRepository(repo.full_name, contents, fileContents);
      setAnalysis(result);
      await analyzeFolder('', contents);
    } catch (err: any) {
      setError(err.message || "An error occurred during analysis.");
    } finally {
      setLoading(false);
      setAnalyzingRepoId(null);
    }
  };

  const handleLogin = (token: string) => {
    localStorage.setItem('gh_token', token);
    setAuth({ token, user: null });
  };

  const handleLogout = () => {
    localStorage.removeItem('gh_token');
    setAuth({ token: null, user: null });
    setSelectedRepo(null);
  };

  if (!auth.token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d1117] p-4">
        <div className="max-w-md w-full bg-[#161b22] border border-[#30363d] rounded-xl p-8 shadow-2xl text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-blue-500/20 animate-pulse">
            <i className="fab fa-github text-4xl text-white"></i>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">GitLens AI</h1>
          <p className="text-[#8b949e] mb-8">Professional Architectural Deep-Dive Tool</p>
          <div className="space-y-4">
            <input 
              type="password" 
              placeholder="Paste GitHub Token (repo scope)"
              className="w-full bg-[#0d1117] border border-[#30363d] text-white px-4 py-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              id="tokenInput"
            />
            <button 
              onClick={() => {
                const val = (document.getElementById('tokenInput') as HTMLInputElement).value;
                if (val) handleLogin(val);
              }}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg shadow-lg transition-all active:scale-95"
            >
              Start Analysis
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#0d1117]">
      <div className="w-full md:w-72 border-r border-[#30363d] bg-[#161b22] flex flex-col">
        <div className="p-4 border-b border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2 overflow-hidden">
            <img src={auth.user?.avatar_url} className="w-6 h-6 rounded-full" alt="avatar" />
            <span className="font-bold text-xs text-white truncate">{auth.user?.login}</span>
          </div>
          <button onClick={handleLogout} className="text-[#8b949e] hover:text-red-400 text-xs transition-colors">
            <i className="fas fa-power-off"></i>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {repos.map(repo => (
            <button
              key={repo.id}
              onClick={() => analyzeRepo(repo)}
              className={`w-full text-left p-3 border-b border-[#30363d] hover:bg-[#1f242c] transition-all group relative ${selectedRepo?.id === repo.id ? 'bg-[#1f242c] border-l-4 border-l-blue-500' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white group-hover:text-blue-400 block truncate">{repo.name}</span>
                {analyzingRepoId === repo.id && <i className="fas fa-circle-notch fa-spin text-blue-500 text-[10px]"></i>}
              </div>
              <span className="text-[10px] text-[#8b949e]">{repo.language || 'Unknown'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        {!selectedRepo ? (
          <div className="flex-1 flex flex-col items-center justify-center opacity-30">
            <i className="fas fa-microchip text-7xl mb-4"></i>
            <h2 className="text-2xl font-bold">Awaiting Signal...</h2>
          </div>
        ) : loading ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-[#0d1117] z-50">
            <div className="relative mb-8">
              <div className="w-24 h-24 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <i className="fas fa-brain text-2xl text-blue-500 animate-pulse"></i>
              </div>
            </div>
            <p className="text-xl font-mono text-blue-400 mb-2">{loadingMessage}</p>
            <div className="w-64 h-1 bg-[#161b22] rounded-full overflow-hidden">
               <div className="h-full bg-blue-500 animate-[loading_2s_ease-in-out_infinite]" style={{ width: '40%' }}></div>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-lg font-bold text-white">{selectedRepo.name}</h1>
                <div className="flex border border-[#30363d] rounded-md overflow-hidden bg-[#0d1117]">
                  {[
                    { id: 'architecture', icon: 'fa-sitemap', label: 'Overview' },
                    { id: 'explorer', icon: 'fa-folder-open', label: 'Deep Dive Explorer' },
                    { id: 'commits', icon: 'fa-history', label: 'History' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`px-3 py-1 text-xs transition-all flex items-center gap-2 ${activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-[#8b949e] hover:bg-[#1f242c]'}`}
                    >
                      <i className={`fas ${tab.icon}`}></i> {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              {activeTab === 'architecture' && analysis && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <ConnectionGraph analysis={analysis} />
                    </div>
                    <div className="space-y-6">
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-5">
                        <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-3">Architectural DNA</h3>
                        <p className="text-sm text-[#c9d1d9] leading-relaxed">{analysis.summary}</p>
                        <div className="mt-4 pt-4 border-t border-[#30363d]">
                          <span className="text-[10px] text-[#8b949e] uppercase">Pattern:</span>
                          <span className="ml-2 text-xs font-mono text-white">{analysis.architectureType}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'explorer' && (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-full min-h-[600px]">
                  <div className="lg:col-span-1 bg-[#161b22] border border-[#30363d] rounded-lg overflow-hidden flex flex-col">
                    <div className="p-3 bg-[#0d1117]/50 border-b border-[#30363d] space-y-3">
                      <div className="flex items-center gap-2 text-xs">
                        <button onClick={() => navigateToFolder('')} className="text-[#8b949e] hover:text-white">root</button>
                        {pathHistory.map((seg, i) => (
                          <React.Fragment key={i}>
                            <span className="text-[#484f58]">/</span>
                            <button 
                              onClick={() => navigateToFolder(pathHistory.slice(0, i+1).join('/'))}
                              className="text-[#8b949e] hover:text-white truncate"
                            >
                              {seg}
                            </button>
                          </React.Fragment>
                        ))}
                        {isFolderNavigating && <i className="fas fa-circle-notch fa-spin text-blue-500 ml-auto"></i>}
                      </div>
                      <div className="relative">
                        <i className="fas fa-search absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[#484f58]"></i>
                        <input 
                          type="text" 
                          placeholder="Filter contents..."
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-md pl-7 pr-3 py-1.5 text-[10px] text-white focus:outline-none focus:border-blue-500"
                          value={explorerSearch}
                          onChange={(e) => setExplorerSearch(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar relative">
                      {isFolderNavigating ? (
                        <div className="absolute inset-0 bg-[#161b22]/50 flex items-center justify-center z-10">
                           <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl"></i>
                        </div>
                      ) : null}
                      {filteredFiles.sort((a,b) => (a.type === b.type ? 0 : a.type === 'dir' ? -1 : 1)).map(file => (
                        <button
                          key={file.path}
                          onClick={() => file.type === 'dir' ? navigateToFolder(file.path) : handleDeepFileAnalysis(file)}
                          className={`w-full text-left p-2.5 border-b border-[#30363d]/50 hover:bg-[#1f242c] flex items-center gap-3 transition-colors ${selectedFile?.path === file.path ? 'bg-blue-500/10' : ''}`}
                        >
                          <i className={`fas ${file.type === 'dir' ? 'fa-folder text-yellow-500' : 'fa-file-code text-blue-400'} w-4 text-center`}></i>
                          <span className="text-xs text-[#c9d1d9] truncate">{file.name}</span>
                        </button>
                      ))}
                      {filteredFiles.length === 0 && (
                        <div className="p-8 text-center text-[10px] text-[#484f58]">
                          No files match your filter.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-3 flex flex-col gap-6">
                    {explorerLoading ? (
                      <div className="flex-1 flex flex-col items-center justify-center bg-[#161b22] border border-[#30363d] rounded-lg">
                        <div className="relative mb-4">
                          <i className="fas fa-atom text-4xl text-blue-500 animate-spin"></i>
                          <i className="fas fa-brain absolute -top-1 -right-1 text-xs text-purple-400 animate-pulse"></i>
                        </div>
                        <p className="text-sm font-mono text-blue-400">Deep structural scan by Gemini...</p>
                      </div>
                    ) : selectedFile ? (
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-6 animate-in slide-in-from-right-4 duration-500">
                        <div className="flex items-center justify-between mb-6">
                          <h2 className="text-xl font-bold flex items-center gap-3">
                            <i className="fas fa-microscope text-blue-500"></i>
                            {selectedFile.name}
                          </h2>
                          <span className="text-[10px] px-2 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/30 rounded uppercase font-bold tracking-tighter">File Context</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <div className="space-y-6">
                            <div>
                              <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">Purpose & Importance</h4>
                              <p className="text-sm text-[#c9d1d9] leading-relaxed">{fileAnalysis?.explanation}</p>
                            </div>
                            <div>
                              <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">Key Logic Modules</h4>
                              <div className="space-y-3">
                                {fileAnalysis?.keyFunctions.map((fn, i) => (
                                  <div key={i} className="bg-[#0d1117] p-3 rounded border border-[#30363d] group hover:border-blue-500/50 transition-colors">
                                    <p className="text-xs font-mono text-blue-400 mb-1">{fn.name}</p>
                                    <p className="text-[11px] text-[#8b949e]">{fn.description}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="space-y-6">
                            <div className="bg-[#0d1117] p-4 rounded border border-[#30363d]">
                              <h4 className="text-[10px] font-bold text-yellow-500 uppercase mb-2 tracking-widest">Architecture Usage</h4>
                              <p className="text-[11px] text-[#c9d1d9] leading-relaxed mb-4">{fileAnalysis?.usage}</p>
                              <h4 className="text-[10px] font-bold text-red-500 uppercase mb-2 tracking-widest">Technical Pros & Cons</h4>
                              <p className="text-[11px] text-[#c9d1d9] whitespace-pre-wrap leading-relaxed">{fileAnalysis?.prosAndCons}</p>
                            </div>
                            <div>
                              <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">File Lineage (Contributors)</h4>
                              <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                                {fileCommits.map((c, i) => (
                                  <div key={i} className="flex items-center gap-3 text-[10px] p-2 hover:bg-[#1f242c] rounded">
                                    <img src={c.author.avatar_url} className="w-5 h-5 rounded-full" alt="avatar" />
                                    <span className="font-bold text-white min-w-[60px]">{c.author.login}</span>
                                    <span className="text-[#8b949e] truncate flex-1">{c.message}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : folderAnalysis ? (
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-6 animate-in fade-in duration-500">
                        <div className="flex items-center justify-between mb-6">
                          <h2 className="text-xl font-bold flex items-center gap-3">
                            <i className="fas fa-folder-open text-yellow-500"></i>
                            {pathHistory[pathHistory.length - 1] || 'root'}
                          </h2>
                          <span className="text-[10px] px-2 py-1 bg-yellow-500/10 text-yellow-500 border border-yellow-500/30 rounded uppercase font-bold tracking-tighter">Folder context</span>
                        </div>

                        <div className="space-y-8">
                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">Primary Objective</h4>
                            <p className="text-sm text-[#c9d1d9] leading-relaxed">{folderAnalysis.purpose}</p>
                          </section>

                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">Structural Significance</h4>
                            <p className="text-sm text-[#c9d1d9] leading-relaxed">{folderAnalysis.significance}</p>
                          </section>

                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-2 tracking-widest">Key Components Within</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {folderAnalysis.keyFilesDescription.map((file, idx) => (
                                <div key={idx} className="bg-[#0d1117] p-3 rounded border border-[#30363d]">
                                  <p className="text-xs font-bold text-blue-400 mb-1">{file.name}</p>
                                  <p className="text-[11px] text-[#8b949e]">{file.role}</p>
                                </div>
                              ))}
                            </div>
                          </section>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex items-center justify-center border-2 border-dashed border-[#30363d] rounded-lg opacity-40">
                        <div className="text-center">
                          <i className="fas fa-hand-pointer text-4xl mb-4"></i>
                          <p>Navigate to a folder or click a file for a contextual breakdown</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'commits' && (
                <div className="max-w-4xl mx-auto space-y-4">
                  <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                    <i className="fas fa-stream text-blue-500"></i>
                    Global Repository Timeline
                  </h3>
                  <div className="space-y-3">
                    {commits.map((commit, idx) => (
                      <div key={idx} className="bg-[#161b22] border border-[#30363d] p-4 rounded-lg flex items-start gap-4 hover:border-[#484f58] transition-all">
                        <img src={commit.author.avatar_url} className="w-10 h-10 rounded-full border border-[#30363d]" alt="avatar" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-bold text-white">{commit.author.login}</span>
                            <span className="text-xs text-[#8b949e]">{new Date(commit.date).toLocaleString()}</span>
                          </div>
                          <p className="text-sm text-[#c9d1d9] font-mono leading-snug">{commit.message}</p>
                          <div className="mt-2 flex items-center gap-3">
                            <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">{commit.sha.substring(0, 7)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default App;
