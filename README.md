
# GitLens AI - Advanced Repository Architect

GitLens AI is a next-generation repository analysis tool powered by Gemini Pro. It provides a multi-dimensional view of source code, combining structural analysis, dependency mapping, and contributor insights into a single interactive dashboard.

![GitLens AI Dashboard](https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=2070&auto=format&fit=crop) 

## 🚀 How to Use This Tool

Anyone with a GitHub account can use GitLens AI. **Note: You do NOT need a Gemini API key.** The AI intelligence is built into the platform; you only provide a GitHub token to allow the app to read your code.

### 1. Generate a GitHub Access Token
To read your repository data, the app needs permission via a **Personal Access Token (Classic)**:
1. Go to your [GitHub Settings > Developer Settings](https://github.com/settings/tokens).
2. Click **Generate new token (classic)**.
3. Give it a name (e.g., "GitLens AI").
4. Select the **`repo`** scope (to see your code) and **`user`** scope (to see your profile).
5. Copy the generated token immediately—you won't be able to see it again!

### 2. Launch & Log In
1. Open the GitLens AI application.
2. Paste your **GitHub Token** into the login field.
3. Click **Start Analysis**. Your token is stored safely in your browser's local storage and is never sent to our servers (only to GitHub's official API).

### 3. Select and Analyze
1. Browse your repository list in the **left sidebar**.
2. Click on any repository to start the AI analysis. 
3. **Wait a few moments**: The app will fetch your files, map dependencies, and consult Gemini AI to build an architectural overview.

### 4. Explore Deeply
- **Overview Tab**: View the high-level architecture and a visual map of how files connect.
- **Deep Dive Explorer**: Navigate folders. Click any folder for a "What is this folder for?" summary, or click any file (like `.py`, `.js`, `.ts`) for an exact breakdown of what it does, why it's there, and its pros/cons.
- **History Tab**: See the timeline of who committed what and when.

---

## 🧠 Features

### Gemini-Powered Analysis
- **Global Overview**: Get a high-level summary of the repository's architecture (Microservices, Monolith, MVC, etc.).
- **Deep File Deep-Dives**: Explain exact logic, key functions, and implementation risks.
- **Folder Context**: Contextualized analysis of directories to understand their role in the project structure.

### Interactive Dependency Mapping
- **Visual Graph**: Real-time D3.js powered visualization of file interactions.
- **Connection Insights**: Identify exactly which files depend on which modules.

### Contributor & History Timeline
- **Global History**: View a unified commit timeline.
- **File-Specific Lineage**: See who modified specific lines and why.

## 🛠️ Technology Stack
- **Frontend**: React 19, Tailwind CSS.
- **Visualization**: D3.js.
- **AI Engine**: Google Gemini 3 Pro (Injected via Environment).
- **Data Source**: GitHub REST API.

---
*Built for engineers, by engineers. Instantly understand any codebase.*
