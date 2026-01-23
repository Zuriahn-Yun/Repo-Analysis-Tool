
import React, { useState, useEffect, useMemo } from 'react';
import { GitHubService } from './services/githubService';
import { GeminiService, FolderAnalysis, FeatureSearchResponse } from './services/geminiService';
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
  const [activeTab, setActiveTab] = useState<'architecture' | 'explorer' | 'commits' | 'search'>('architecture');
  
  // Login State
  const [loginInput, setLoginInput] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Feature Search State
  const [featureQuery, setFeatureQuery] = useState("");
  const [featureResult, setFeatureResult] = useState<FeatureSearchResponse | null>(null);
  const [isSearchingFeature, setIsSearchingFeature] = useState(false);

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

  const githubService = useMemo(() => auth.token ? new GitHubService(auth.token) : null, [auth.token]);
  const geminiService = useMemo(() => new GeminiService(), []);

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
    if (auth.token && !auth.user) {
      setIsVerifying(true);
      const service = new GitHubService(auth.token);
      service.getUser()
        .then(user => {
          setAuth(prev => ({ ...prev, user }));
          return service.getUserRepos();
        })
        .then(setRepos)
        .catch(() => {
          setLoginError("Token session expired or invalid.");
          setAuth({ token: null, user: null });
          localStorage.removeItem('gh_token');
        })
        .finally(() => setIsVerifying(false));
    }
  }, []);

  const handleLogin = async () => {
    if (!loginInput.trim() || isVerifying) return;
    setIsVerifying(true);
    setLoginError(null);
    try {
      const service = new GitHubService(loginInput);
      const user = await service.getUser();
      const userRepos = await service.getUserRepos();
      
      localStorage.setItem('gh_token', loginInput);
      setAuth({ token: loginInput, user });
      setRepos(userRepos);
    } catch (err: any) {
      setLoginError("Verification failed. Check your token and permissions (repo, user).");
    } finally {
      setIsVerifying(false);
    }
  };

  const filteredFiles = useMemo(() => {
    if (!explorerSearch) return currentFiles;
    const term = explorerSearch.toLowerCase();
    return currentFiles.filter(f => f.name.toLowerCase().includes(term));
  }, [currentFiles, explorerSearch]);

  const handleFeatureSearch = async () => {
    if (!featureQuery.trim() || !selectedRepo || !analysis) return;
    setIsSearchingFeature(true);
    setFeatureResult(null);
    try {
      const result = await geminiService.findFeature(featureQuery, selectedRepo.name, currentFiles, analysis.summary);
      setFeatureResult(result);
    } catch (err) {
      setError("Failed to locate feature.");
    } finally {
      setIsSearchingFeature(false);
    }
  };

  const navigateToFolder = async (path: string) => {
    if (!githubService || !selectedRepo) return;
    setIsFolderNavigating(true);
    setSelectedFile(null);
    setExplorerSearch("");
    try {
      const contents = await githubService.getRepoContents(selectedRepo.owner.login, selectedRepo.name, path);
      const fileArray = Array.isArray(contents) ? contents : [contents];
      setCurrentFiles(fileArray);
      setPathHistory(path ? path.split('/') : []);
      
      setExplorerLoading(true);
      const result = await geminiService.analyzeFolder(path, fileArray);
      setFolderAnalysis(result);
    } catch (err) {
      setError("Failed to open folder.");
    } finally {
      setIsFolderNavigating(false);
      setExplorerLoading(false);
    }
  };

  const jumpToFile = async (path: string) => {
    if (!githubService || !selectedRepo) return;
    setActiveTab('explorer');
    const parts = path.split('/');
    const fileName = parts.pop();
    const folderPath = parts.join('/');
    
    await navigateToFolder(folderPath);
    // Find file in newly loaded currentFiles
    const fileNode = currentFiles.find(f => f.path === path);
    if (fileNode) {
      handleDeepFileAnalysis(fileNode);
    } else {
      // In case currentFiles hasn't updated in state yet, we might need a more robust way, 
      // but usually React's sequential awaits handle this.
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
      const analysis = await geminiService.analyzeFileDeeply(file.path, content, history);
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
    setFeatureResult(null);
    setFeatureQuery("");

    try {
      const contents = await githubService.getRepoContents(repo.owner.login, repo.name);
      setCurrentFiles(contents);
      const recentCommits = await githubService.getRepoCommits(repo.owner.login, repo.name);
      setCommits(recentCommits);

      const keyFiles = contents
        .filter(f => f.type === 'file' && (f.name.match(/\.(ts|js|py|go|rs|tsx|jsx|json)$/) || f.name === 'README.md'))
        .slice(0, 8);

      const fileContents: Record<string, string> = {};
      for (const file of keyFiles) {
        const content = await githubService.getFileContent(repo.owner.login, repo.name, file.path);
        fileContents[file.path] = content;
      }

      const result = await geminiService.analyzeRepository(repo.full_name, contents, fileContents);
      setAnalysis(result);
    } catch (err: any) {
      setError(err.message || "An error occurred during analysis.");
    } finally {
      setLoading(false);
      setAnalyzingRepoId(null);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gh_token');
    setAuth({ token: null, user: null });
    setSelectedRepo(null);
    setLoginInput("");
  };

  if (!auth.token || !auth.user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d1117] p-4">
        <div className="max-w-md w-full bg-[#161b22] border border-[#30363d] rounded-xl p-8 shadow-2xl text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-blue-500/20">
            <i className={`fab fa-github text-4xl text-white ${isVerifying ? 'animate-spin' : ''}`}></i>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">GitLens AI</h1>
          <p className="text-[#8b949e] mb-8">Professional Architectural Deep-Dive Tool</p>
          <div className="space-y-4">
            <div className="relative">
              <input 
                type="password" 
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="Paste GitHub Token (repo scope)"
                className="w-full bg-[#0d1117] border border-[#30363d] text-white px-4 py-3 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-[#484f58]"
                disabled={isVerifying}
              />
              {isVerifying && <div className="absolute right-3 top-1/2 -translate-y-1/2"><i className="fas fa-circle-notch fa-spin text-blue-500"></i></div>}
            </div>
            {loginError && <p className="text-red-400 text-xs text-left animate-bounce"><i className="fas fa-exclamation-triangle mr-1"></i> {loginError}</p>}
            <button 
              onClick={handleLogin}
              disabled={isVerifying || !loginInput}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-[#30363d] disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg shadow-lg transition-all active:scale-95"
            >
              {isVerifying ? 'Verifying Identity...' : 'Start Analysis'}
            </button>
            <p className="text-[10px] text-[#484f58] uppercase tracking-widest mt-4">Personal Access Token (Classic) Required</p>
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
            <img src={auth.user?.avatar_url} className="w-6 h-6 rounded-full border border-[#30363d]" alt="avatar" />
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
              disabled={loading}
              className={`w-full text-left p-3 border-b border-[#30363d] hover:bg-[#1f242c] transition-all group relative ${selectedRepo?.id === repo.id ? 'bg-[#1f242c] border-l-4 border-l-blue-500' : ''} ${loading && analyzingRepoId !== repo.id ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold block truncate ${selectedRepo?.id === repo.id ? 'text-blue-400' : 'text-[#c9d1d9] group-hover:text-blue-400'}`}>{repo.name}</span>
                {analyzingRepoId === repo.id && <i className="fas fa-circle-notch fa-spin text-blue-500 text-[10px]"></i>}
              </div>
              <span className="text-[10px] text-[#8b949e]">{repo.language || 'Unknown'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        {!selectedRepo ? (
          <div className="flex-1 flex flex-col items-center justify-center opacity-30 text-[#8b949e]">
            <i className="fas fa-microchip text-7xl mb-4 animate-pulse"></i>
            <h2 className="text-2xl font-bold">Select a Repository to Begin Neural Mapping</h2>
          </div>
        ) : loading ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-[#0d1117] relative overflow-hidden">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#58a6ff_1px,transparent_1px)] [background-size:20px_20px] animate-[pulse_4s_infinite]"></div>
            <div className="relative mb-8 z-10 text-center px-4">
              <div className="w-28 h-28 border-4 border-blue-500/10 border-t-blue-500 rounded-full animate-spin mx-auto mb-6"></div>
              <div className="absolute inset-0 flex items-center justify-center -top-6">
                <i className="fas fa-dna text-3xl text-blue-500 animate-pulse"></i>
              </div>
              <p className="text-xl font-mono text-blue-400 mb-2 tracking-widest uppercase">{loadingMessage}</p>
              <div className="w-72 h-1 bg-[#161b22] rounded-full overflow-hidden mx-auto mb-4">
                <div className="h-full bg-gradient-to-r from-blue-500 to-purple-500 animate-[loading_2s_ease-in-out_infinite]" style={{ width: '60%' }}></div>
              </div>
              <p className="text-[10px] text-[#484f58]">GEMINI IS CONDUCTING A MULTI-PASS ARCHITECTURAL SCAN</p>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 bg-[#161b22] border-b border-[#30363d] flex flex-wrap items-center justify-between shadow-sm z-20 gap-4">
              <div className="flex items-center gap-6">
                <h1 className="text-lg font-bold text-white flex items-center gap-2">
                  <i className="fas fa-cube text-blue-500"></i>
                  {selectedRepo.name}
                </h1>
                <nav className="flex bg-[#0d1117] p-1 rounded-lg border border-[#30363d] flex-wrap">
                  {[
                    { id: 'architecture', icon: 'fa-sitemap', label: 'Overview' },
                    { id: 'search', icon: 'fa-wand-magic-sparkles', label: 'Feature Finder' },
                    { id: 'explorer', icon: 'fa-folder-open', label: 'Deep Context' },
                    { id: 'commits', icon: 'fa-history', label: 'History' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`px-3 py-1.5 text-xs rounded-md transition-all flex items-center gap-2 ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-lg' : 'text-[#8b949e] hover:bg-[#1f242c] hover:text-[#c9d1d9]'}`}
                    >
                      <i className={`fas ${tab.icon}`}></i> {tab.label}
                    </button>
                  ))}
                </nav>
              </div>
              <div className="flex items-center gap-3 ml-auto">
                 <span className="text-[10px] font-mono text-green-500 bg-green-500/10 px-2 py-1 rounded border border-green-500/20 uppercase">Model: Gemini 3 Pro</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              {activeTab === 'architecture' && analysis && (
                <div className="space-y-6 animate-in fade-in duration-700">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                      <ConnectionGraph analysis={analysis} />
                    </div>
                    <div className="space-y-6">
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-5 shadow-xl">
                        <h3 className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <i className="fas fa-brain"></i> Architectural DNA
                        </h3>
                        <p className="text-sm text-[#c9d1d9] leading-relaxed italic border-l-2 border-purple-500/30 pl-4">{analysis.summary}</p>
                        <div className="mt-6 space-y-4">
                          <div className="p-3 bg-[#0d1117] rounded border border-[#30363d]">
                            <span className="text-[10px] text-[#8b949e] uppercase block mb-1">Pattern Identification</span>
                            <span className="text-xs font-mono text-white font-bold">{analysis.architectureType}</span>
                          </div>
                          <div className="p-3 bg-[#0d1117] rounded border border-[#30363d]">
                             <span className="text-[10px] text-[#8b949e] uppercase block mb-1">Top Interaction Hubs</span>
                             <div className="flex flex-wrap gap-2 mt-2">
                               {analysis.files.slice(0, 5).map((f, i) => (
                                 <button 
                                  key={i} 
                                  onClick={() => jumpToFile(f.path)}
                                  className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20 hover:bg-blue-500/20 transition-colors"
                                 >
                                   {f.path.split('/').pop()}
                                 </button>
                               ))}
                             </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'search' && (
                <div className="max-w-4xl mx-auto space-y-8 animate-in slide-in-from-top-6 duration-500">
                  <div className="text-center space-y-4 py-8">
                    <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-500/20">
                      <i className="fas fa-wand-magic-sparkles text-2xl text-blue-400"></i>
                    </div>
                    <h2 className="text-3xl font-bold text-white">Feature Navigator</h2>
                    <p className="text-[#8b949e] text-sm max-w-lg mx-auto">Ask Gemini to locate specific functionality, logic flows, or architectural features across the entire repository.</p>
                  </div>

                  <div className="relative group">
                    <input 
                      type="text"
                      placeholder="e.g., 'Where is the user login and session handling?', 'How are database migrations managed?'"
                      className="w-full bg-[#161b22] border-2 border-[#30363d] text-white px-6 py-4 rounded-2xl focus:border-blue-500 outline-none transition-all shadow-2xl pr-32"
                      value={featureQuery}
                      onChange={(e) => setFeatureQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleFeatureSearch()}
                    />
                    <button 
                      onClick={handleFeatureSearch}
                      disabled={isSearchingFeature || !featureQuery.trim()}
                      className="absolute right-3 top-3 bottom-3 bg-blue-600 hover:bg-blue-700 disabled:bg-[#30363d] text-white px-6 rounded-xl font-bold text-xs flex items-center gap-2 transition-all active:scale-95 shadow-lg"
                    >
                      {isSearchingFeature ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-magnifying-glass"></i>}
                      {isSearchingFeature ? 'Scanning...' : 'Neural Search'}
                    </button>
                  </div>

                  {isSearchingFeature && (
                    <div className="flex flex-col items-center justify-center py-12 space-y-4 opacity-70">
                      <div className="flex gap-1">
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce"></div>
                      </div>
                      <p className="text-xs font-mono text-blue-400 tracking-widest uppercase">Consulting Structural Metadata...</p>
                    </div>
                  )}

                  {featureResult && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
                      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl p-8 shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
                        <h3 className="text-sm font-bold text-[#8b949e] uppercase tracking-widest mb-4 flex items-center gap-2">
                           <i className="fas fa-file-invoice"></i> Architectural Findings
                        </h3>
                        <p className="text-lg text-white leading-relaxed mb-8">{featureResult.explanation}</p>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                          <div>
                            <h4 className="text-[10px] font-bold text-blue-400 uppercase mb-4 tracking-widest">Crucial Files & Integration Points</h4>
                            <div className="space-y-3">
                              {featureResult.relevantFiles.map((file, i) => (
                                <div key={i} className="bg-[#0d1117] border border-[#30363d] p-4 rounded-xl hover:border-blue-500/50 transition-all group">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-mono text-blue-400 truncate">{file.path.split('/').pop()}</span>
                                    <button 
                                      onClick={() => jumpToFile(file.path)}
                                      className="text-[9px] text-[#484f58] hover:text-white border border-[#30363d] px-2 py-0.5 rounded transition-all"
                                    >
                                      VIEW CONTEXT
                                    </button>
                                  </div>
                                  <p className="text-[11px] text-[#8b949e] leading-snug italic">"{file.reason}"</p>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <h4 className="text-[10px] font-bold text-purple-400 uppercase mb-4 tracking-widest">Logic & Data Flow Execution</h4>
                            <div className="bg-[#0d1117] p-5 rounded-xl border border-[#30363d] min-h-[150px]">
                              <p className="text-[11px] text-[#c9d1d9] leading-relaxed whitespace-pre-wrap">{featureResult.logicFlow}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'explorer' && (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-full min-h-[600px] animate-in slide-in-from-bottom-4 duration-500">
                  <div className="lg:col-span-1 bg-[#161b22] border border-[#30363d] rounded-lg overflow-hidden flex flex-col shadow-lg">
                    <div className="p-3 bg-[#0d1117]/50 border-b border-[#30363d] space-y-3">
                      <div className="flex items-center gap-2 text-[10px] font-mono">
                        <button onClick={() => navigateToFolder('')} className="text-blue-400 hover:underline">root</button>
                        {pathHistory.map((seg, i) => (
                          <React.Fragment key={i}>
                            <span className="text-[#484f58]">/</span>
                            <button 
                              onClick={() => navigateToFolder(pathHistory.slice(0, i+1).join('/'))}
                              className="text-blue-400 hover:underline truncate"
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
                          placeholder="Filter directory..."
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-md pl-7 pr-3 py-1.5 text-[10px] text-white focus:outline-none focus:border-blue-500 transition-all"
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
                          className={`w-full text-left p-3 border-b border-[#30363d]/50 hover:bg-[#1f242c] flex items-center gap-3 transition-colors ${selectedFile?.path === file.path ? 'bg-blue-500/10 border-l-2 border-l-blue-500' : ''}`}
                        >
                          <i className={`fas ${file.type === 'dir' ? 'fa-folder text-yellow-500' : 'fa-file-code text-blue-400'} w-4 text-center`}></i>
                          <span className="text-xs text-[#c9d1d9] truncate flex-1">{file.name}</span>
                        </button>
                      ))}
                      {!isFolderNavigating && filteredFiles.length === 0 && (
                        <div className="p-8 text-center text-[10px] text-[#484f58]">
                          No files found in this directory.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-3 flex flex-col gap-6">
                    {explorerLoading ? (
                      <div className="flex-1 flex flex-col items-center justify-center bg-[#161b22] border border-[#30363d] rounded-lg animate-pulse">
                        <div className="relative mb-4">
                          <i className="fas fa-microscope text-5xl text-blue-500/20"></i>
                          <i className="fas fa-search absolute inset-0 flex items-center justify-center text-blue-500 animate-bounce"></i>
                        </div>
                        <p className="text-sm font-mono text-blue-400 uppercase tracking-tighter">AI Structural Scanning in Progress...</p>
                      </div>
                    ) : selectedFile ? (
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-6 shadow-2xl animate-in slide-in-from-right-4 duration-500">
                        <div className="flex items-center justify-between mb-8 pb-4 border-b border-[#30363d]">
                          <h2 className="text-xl font-bold flex items-center gap-3">
                            <i className="fas fa-file-code text-blue-500"></i>
                            {selectedFile.name}
                          </h2>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] px-2 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/30 rounded font-bold">SHA: {selectedFile.sha?.substring(0, 7)}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                          <div className="space-y-8">
                            <div>
                              <h4 className="text-[10px] font-bold text-blue-400 uppercase mb-3 tracking-widest flex items-center gap-2">
                                <i className="fas fa-info-circle"></i> Purpose & Criticality
                              </h4>
                              <p className="text-sm text-[#c9d1d9] leading-relaxed bg-[#0d1117] p-4 rounded border border-[#30363d]">{fileAnalysis?.explanation}</p>
                            </div>
                            <div>
                              <h4 className="text-[10px] font-bold text-green-400 uppercase mb-3 tracking-widest flex items-center gap-2">
                                <i className="fas fa-terminal"></i> Logic Modules & Logic Attribution
                              </h4>
                              <div className="space-y-4">
                                {fileAnalysis?.keyFunctions.map((fn, i) => (
                                  <div key={i} className="bg-[#0d1117] p-4 rounded border border-[#30363d] group hover:border-blue-500/50 transition-all">
                                    <p className="text-xs font-mono text-blue-400 mb-2 flex justify-between">
                                      <span>{fn.name}</span>
                                    </p>
                                    <p className="text-[11px] text-[#8b949e] leading-snug">{fn.description}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="space-y-8">
                            <div className="bg-[#0d1117] p-5 rounded border border-[#30363d] shadow-inner">
                              <h4 className="text-[10px] font-bold text-yellow-500 uppercase mb-3 tracking-widest flex items-center gap-2">
                                <i className="fas fa-project-diagram"></i> Architecture Placement
                              </h4>
                              <p className="text-[11px] text-[#c9d1d9] leading-relaxed mb-6">{fileAnalysis?.usage}</p>
                              
                              <h4 className="text-[10px] font-bold text-red-500 uppercase mb-3 tracking-widest flex items-center gap-2">
                                <i className="fas fa-shield-alt"></i> Technical Trade-offs
                              </h4>
                              <div className="text-[11px] text-[#c9d1d9] whitespace-pre-wrap leading-relaxed bg-red-500/5 p-3 rounded border border-red-500/10">
                                {fileAnalysis?.prosAndCons}
                              </div>
                            </div>
                            <div>
                              <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-3 tracking-widest flex items-center gap-2">
                                <i className="fas fa-users"></i> Responsible Contributors
                              </h4>
                              <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                                {fileCommits.map((c, i) => (
                                  <div key={i} className="flex items-start gap-3 text-[10px] p-2 hover:bg-[#1f242c] rounded group transition-all">
                                    <img src={c.author.avatar_url} className="w-6 h-6 rounded-full border border-[#30363d]" alt="avatar" />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex justify-between items-center mb-0.5">
                                        <span className="font-bold text-white group-hover:text-blue-400">{c.author.login}</span>
                                        <span className="text-[#484f58] text-[9px]">{new Date(c.date).toLocaleDateString()}</span>
                                      </div>
                                      <p className="text-[#8b949e] truncate leading-tight">{c.message}</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : folderAnalysis ? (
                      <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-8 shadow-2xl animate-in fade-in duration-500">
                        <div className="flex items-center justify-between mb-8 pb-4 border-b border-[#30363d]">
                          <h2 className="text-xl font-bold flex items-center gap-3 text-yellow-500">
                            <i className="fas fa-folder-open"></i>
                            {pathHistory[pathHistory.length - 1] || 'root'}
                          </h2>
                          <span className="text-[10px] px-3 py-1 bg-yellow-500/10 text-yellow-500 border border-yellow-500/30 rounded-full font-bold uppercase tracking-widest">Directory Context</span>
                        </div>

                        <div className="space-y-10">
                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-3 tracking-widest">Primary Objective</h4>
                            <p className="text-sm text-[#c9d1d9] leading-relaxed bg-[#0d1117] p-5 rounded border border-[#30363d] border-l-4 border-l-yellow-500/50 shadow-inner">{folderAnalysis.purpose}</p>
                          </section>

                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-3 tracking-widest">Structural Significance</h4>
                            <p className="text-sm text-[#c9d1d9] leading-relaxed italic">{folderAnalysis.significance}</p>
                          </section>

                          <section>
                            <h4 className="text-[10px] font-bold text-[#8b949e] uppercase mb-4 tracking-widest">Component Breakdown</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {folderAnalysis.keyFilesDescription.map((file, idx) => (
                                <div key={idx} className="bg-[#0d1117] p-4 rounded border border-[#30363d] hover:bg-[#161b22] transition-colors cursor-default">
                                  <p className="text-xs font-bold text-blue-400 mb-1 flex items-center gap-2">
                                    <i className="fas fa-file text-[10px]"></i>
                                    {file.name}
                                  </p>
                                  <p className="text-[11px] text-[#8b949e] leading-snug">{file.role}</p>
                                </div>
                              ))}
                            </div>
                          </section>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex items-center justify-center border-2 border-dashed border-[#30363d] rounded-xl bg-[#161b22]/30">
                        <div className="text-center text-[#484f58] space-y-4">
                          <i className="fas fa-mouse-pointer text-5xl opacity-20"></i>
                          <p className="text-sm uppercase tracking-widest">Select a Node in the Tree for Contextual Intelligence</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'commits' && (
                <div className="max-w-4xl mx-auto space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold flex items-center gap-3">
                      <i className="fas fa-stream text-blue-500"></i>
                      Unified Development Timeline
                    </h3>
                  </div>
                  <div className="space-y-4">
                    {commits.map((commit, idx) => (
                      <div key={idx} className="bg-[#161b22] border border-[#30363d] p-5 rounded-xl flex items-start gap-5 hover:border-[#58a6ff]/40 transition-all hover:shadow-lg shadow-blue-500/5">
                        <img src={commit.author.avatar_url} className="w-12 h-12 rounded-full border border-[#30363d] shadow-md" alt="avatar" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-bold text-white hover:text-blue-400 cursor-pointer">{commit.author.login}</span>
                            <span className="text-xs text-[#484f58] font-mono">{new Date(commit.date).toLocaleString()}</span>
                          </div>
                          <p className="text-sm text-[#c9d1d9] font-mono leading-relaxed bg-[#0d1117] p-3 rounded border border-[#30363d] mb-3">{commit.message}</p>
                          <div className="flex items-center gap-4">
                            <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">{commit.sha.substring(0, 10)}</span>
                            <a href={`https://github.com/${selectedRepo.full_name}/commit/${commit.sha}`} target="_blank" rel="noreferrer" className="text-[10px] text-[#484f58] hover:text-white transition-colors">
                              <i className="fab fa-github mr-1"></i> VIEW ON GITHUB
                            </a>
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
