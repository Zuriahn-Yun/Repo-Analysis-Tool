
# GitLens AI - Advanced Repository Architect

GitLens AI is a next-generation repository analysis tool powered by Gemini Pro. It provides a multi-dimensional view of source code, combining structural analysis, dependency mapping, and contributor insights into a single interactive dashboard.

![GitLens AI Dashboard](https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=2070&auto=format&fit=crop) 
*(Example screenshot: Architectural overview with D3 dependency graph)*

## Features

### Gemini-Powered Analysis
- **Global Overview**: Get a high-level summary of the repository's architecture (Microservices, Monolith, MVC, etc.).
- **Deep File Deep-Dives**: Click any source file to get an explanation of its internal logic, key functions, and pros/cons.
- **Folder Context**: Contextualized analysis of directories to understand their role in the project structure.

### Interactive Dependency Mapping
- **Visual Graph**: Real-time D3.js powered visualization of how files interact and connect with each other.
- **Connection Insights**: See exactly which files depend on which modules.

### Contributor & History Timeline
- **Global History**: View a unified commit timeline across the whole repository.
- **File-Specific Lineage**: See who modified specific files and why, integrated directly into the file analysis view.

### Structural Explorer
- **Deep Dive Explorer**: Navigate through folders with instant AI-generated context for every directory level.

## Getting Started

1. **Authentication**: Use a GitHub Personal Access Token (PAT) with `repo` and `user` scopes.
2. **Select Repository**: Pick any public or private repository from your account.
3. **Analyze**: Let the AI reconstruct the project blueprint.

## Technology Stack

- **Frontend**: React 19, Tailwind CSS, FontAwesome.
- **Visualization**: D3.js for force-directed dependency graphs.
- **AI Engine**: Google Gemini 3 Pro (via `@google/genai`).
- **Data Source**: GitHub REST API.

---

*Built for engineers who need to understand complex codebases instantly.*
