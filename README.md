# sumaq-yachay 🧠✨

`sumaq-yachay` (Quechua for _Beautiful Knowledge_) is a modular, offline-first active recall and interactive learning application built with Angular, IndexedDB (Dexie.js), and direct Google Drive and Sheets APIs.

It features a **Universal 5-Entity Learning Schema** that seamlessly adapts to technical architectures (e.g., Apache Kafka), philosophical texts (e.g., Nietzsche), and narrative fiction (e.g., Isabel Allende).

## User Manual

Select the application brand to open `/documentation`. The responsive manual follows the language,
light/dark theme, and text size selected in Settings.

Manuals are public Markdown files in `public/docs/en/manual/` and `public/docs/es/manual/`.
List entries such as `{ "file": "Configuracion.md", "menu": "Configuración" }` in the desired menu
order in `public/docs/manuals.json`. Filenames use ASCII letters, digits, underscores, and hyphens;
menu labels may contain accented characters. The menu's numeric routes follow the array positions,
so keep corresponding topics at the same position in both languages to retain the topic when
switching languages. Reordering entries also changes those routes.

`npm start`, `npm run build`, and `npm run watch` validate the index automatically. After adding,
removing, or renaming a manual, update the index and run `npm run docs:index` to verify it.

Run the documentation tests independently with:

```bash
npm test -- --watch=false --ts-config=tsconfig.focused-spec.json --include=src/app/features/documentation/**/*.spec.ts
```

## Study Session Search

`StudySearchService` owns the in-memory keyword shared by Catalog, Learn, Quiz, and the searchable
book-content views. Clearing a search box clears it everywhere; reloading the application starts
with an empty keyword. Catalog also checks locally stored learning content for related books.

Domain tag buttons append canonical hashtags to that keyword without duplicates. The shared
matcher requires the free-text phrase and every exact tag to match, for example
`James Joyce #memory #identity`. Removing hashtags in the search field removes those constraints.

Book and author header buttons add exact metadata constraints such as `book:"Ulysses"` and
`author:"James Joyce"`, preserving existing text and tags. These constraints do not match mere
mentions of the selected title or author in other entries' body text.

Contributor footer buttons add `contributor:"identity"` filters across domains, Catalog, and
Learn without clearing other filters. They display the username but match the full stored
contributor identity; entries from different accounts sharing a username remain distinct.

Run the shared-search integration tests with:

```bash
npm test -- --watch=false --ts-config=tsconfig.focused-spec.json --include=src/app/core/services/search/study-search.service.spec.ts
```

---

## 📋 Table of Contents

- [Architecture & Structural Design](#-architecture--structural-design)
- [Universal 5-Entity Learning Schema](#-universal-5-entity-learning-schema)
- [Backend Configuration](#-backend-configuration)
- [Getting Started & Local Development](#-getting-started--local-development)
- [GitHub Pages Deployment](#-github-pages-deployment)
- [Code Generation & Build Commands](#-code-generation--build-commands)
- [Implementation & AI Roadmaps](#-implementation--ai-roadmaps)

---

## 🏛️ Architecture & Structural Design

The application follows a **Feature-Driven Domain-Driven Design (DDD)** structure divided into four distinct layers:

```
┌─────────────────────────────────────────────────────────────────┐
│                     PRESENTATION LAYER                          │
│        (Smart Components, Dumb Components, View Controllers)    │
└─────────────────────────────────┬───────────────────────────────┘
                                  │ Direct Signal / Observable Access
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                       APPLICATION LAYER                         │
│         (State Facades, Quiz Engines, Sync Coordinators)        │
└─────────────────────────────────┬───────────────────────────────┘
                                  │ Uses Services & Repositories
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                          DOMAIN LAYER                           │
│        (Entities, Schemas, SM-2 Algorithm, Constants)           │
└─────────────────────────────────┬───────────────────────────────┘
                                  │ Persists & Syncs Data
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                    INFRASTRUCTURE LAYER                         │
│        (Dexie IndexedDB, Google Drive adapter, WebLLM API)       │
└─────────────────────────────────────────────────────────────────┘
```

### 📂 Directory Layout

```
src/app/
├── core/                         # Singleton services, Dexie DB & HTTP clients
├── domain/                       # Framework-free business models, SM-2 algorithm, Zod schemas
├── features/                     # Domain-driven feature modules
│   ├── catalog/                  # Master index catalog navigation
│   ├── learning-views/           # Definitions, Process Steppers, Timeline Ribbons
│   ├── active-recall/            # Spaced repetition, Flashcards, Cloze quizzes
│   ├── diagram-engine/           # Dynamic Mermaid.js flowcharts & Mind maps
│   └── sync-engine/              # Background sync queue & write-back worker
├── shared/                       # Reusable UI elements, directives, and pipes
└── app.routes.ts                 # Main standalone routes configuration
```

---

## 🏗️ Universal 5-Entity Learning Schema

Instead of managing unique tabs for every subject, `sumaq-yachay` normalizes knowledge into 5 structural entities. The UI dynamically renders custom views based on the `Category` attribute (`Technical`, `Philosophy`, `Fiction`):

| Entity                           | Technical (e.g., Kafka)          | Philosophy (e.g., Nietzsche)          | Fiction & Narrative (e.g., Allende)           |
| :------------------------------- | :------------------------------- | :------------------------------------ | :-------------------------------------------- |
| **1. Entities**                  | Terms, Architecture, Services    | Philosophical concepts, Core terms    | Characters, Settings, Symbols/Motifs          |
| **2. Relations**                 | Topology, Component interactions | Dialectics, Influence graphs          | Character relationships, Lineage              |
| **3. Excerpts**                  | Code blocks, CLI commands        | Iconic quotes, Aphorisms              | Key narrative passages, Sensory prose         |
| **4. Timelines / Sequences**     | Event logs, Step-by-step flows   | Historical context, Argument flow     | Chronological plot arcs, Chapter events       |
| **5. Scenarios / Active Recall** | Failover cases, Edge cases       | Socratic prompts, Thought experiments | Character motivations, Plot conflict analysis |

---

## ⚙️ Backend Configuration

Google Drive is the only persistence provider:

```typescript
export const environment = {
  googleClientId: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',
} as const;
```

The client signs in with Google OAuth and uses the Drive and Sheets APIs directly. On first use it
locates or creates the application's catalog, book folders, and spreadsheets inside the signed-in
user's Drive.

The Google OAuth client must be configured for the application's origin and must allow these scopes:

```text
https://www.googleapis.com/auth/drive.file
https://www.googleapis.com/auth/spreadsheets
```

Set `googleClientId` to that OAuth web client ID.

---

## 🚀 Getting Started & Local Development

This project uses Angular CLI and supports three environment-specific authentication profiles.

### Prerequisites

- **Node.js**: v18.0.0+ or v20.0.0+ LTS
- **Package Manager**: npm (v9+)

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/sumaq-yachay.git

# Change directory
cd sumaq-yachay

# Install dependencies
npm install
```

### Environment Profiles

| Environment       | File                                         | Backend API                     | Authentication                        |
| :---------------- | :------------------------------------------- | :------------------------------ | :------------------------------------ |
| Local development | `src/environments/environment.ts`            | `http://localhost:8080`         | Custom backend login                  |
| Firebase Hosting  | `src/environments/environment.firebase.ts`   | Configured Firebase backend URL | Custom backend login                  |
| GitHub Pages      | `src/environments/environment.production.ts` | Empty                           | Direct Google Identity Services login |

Angular selects the file through build configurations in `angular.json`.

- `development` uses `environment.ts`.
- `firebase` replaces it with `environment.firebase.ts`.
- `production` replaces it with `environment.production.ts`.

An empty `backendApiUrl` enables the existing direct Google login. A non-empty URL enables backend authentication through:

- `GET /api/auth/google`
- `GET /api/auth/me`
- `POST /api/auth/logout`

Backend requests send cookies with `withCredentials` and use the `XSRF-TOKEN` cookie as the `X-XSRF-TOKEN` header for logout.

### Local Development Server

Start the custom backend on `http://localhost:8080`, then run:

```bash
npm start
```

This uses the `development` configuration and opens `http://localhost:4200/`. The application reloads automatically when source files change.

The explicit equivalent is:

```bash
ng serve --configuration development
```

To build locally with the development profile:

```bash
ng build --configuration development
```

---

## 🚀 GitHub Pages Deployment

This project is configured as a GitHub Pages project site at:

https://leon84ych.github.io/sumaq-yachay/

### Prerequisites

- A GitHub repository with GitHub Pages enabled.
- Node.js and npm installed.
- The repository remote configured as `https://github.com/leon84ych/sumaq-yachay.git`.

### Deploy

From the repository root, run:

```bash
npm install
npm run deploy
```

GitHub Pages uses `environment.production.ts`, so `backendApiUrl` remains empty and authentication continues to connect directly to Google APIs.

The `deploy` script performs the following steps:

1. Builds the Angular application with the `production` configuration.
2. Sets the Angular base URL to the project's GitHub Pages URL.
3. Publishes the generated `dist/sumaq-yachay/browser` directory to the GitHub Pages branch.

The deployment command uses the following base URL:

```text
https://leon84ych.github.io/sumaq-yachay/
```

If the deployment fails, verify that the repository has a `gh-pages` branch or that GitHub Pages is configured to publish from the branch used by `angular-cli-ghpages`.

To verify the deployment after publishing, open:

```text
https://leon84ych.github.io/sumaq-yachay/
```

## 🔥 Firebase Hosting

Firebase uses the `firebase` build configuration and `environment.firebase.ts`. Before deploying, replace the placeholder in that file:

```text
https://api.sumaq-yachay.example.com
```

Build the Firebase bundle locally with:

```bash
npm run build:firebase
```

The Firebase deployment workflow runs this command automatically before publishing.

---

## 🛠️ Code Generation & Build Commands

### Code Generators

Run `ng generate component component-name` to generate a new component. You can also use:

```bash
ng generate directive|pipe|service|class|guard|interface|enum|module
```

### Running Unit Tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

```bash
ng test
```

### Running End-to-End Tests

Run `ng e2e` to execute end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

### Environment Builds

Build for GitHub Pages or direct-Google production usage:

```bash
npm run build -- --configuration production
```

Build for Firebase with custom backend login:

```bash
npm run build:firebase
```

---

## 📑 Implementation & AI Roadmaps

For detailed operational guides and phase-by-phase development schedules, refer to:

- 📄 [`Roadmap.md`](./Roadmap.md) — Implementation schedule for core Angular & Dexie features.
- 📄 [`AI-ROADMAP.md`](./AI-ROADMAP.md) — Phased rollout for Gemini API, Semantic Active Recall, and WebLLM on-device AI.
- 📄 [`ARCHITECTURE-AND-STRUCTURE.md`](./ARCHITECTURE-AND-STRUCTURE.md) — In-depth architectural guidelines.
