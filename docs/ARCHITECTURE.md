# System Architecture - JD Varshan Chat Bot

The **JD Varshan Chat Bot** is engineered as a full-stack, enterprise-ready conversational AI platform. It achieves ChatGPT/Claude-level UX through real-time Server-Sent Events (SSE), modular tool execution, and an swappable AI provider adapter pattern.

---

## 1. High-Level Architecture Diagram

```mermaid
graph TD
    Client["React (Vite) + TypeScript Frontend<br/>(Tailwind CSS, Zustand, React Query)"]
    SSE["Server-Sent Events (SSE) Stream"]
    API["Express TypeScript API<br/>(Helmet, RateLimiter, JWT)"]
    
    subgraph Data & Cache Layer
        DB[("PostgreSQL 16 / Local JSON Fallback")]
        Cache[("Redis 7 / Memory Cache")]
        Storage["Storage Layer (Local Disk / S3)"]
    end
    
    subgraph Intelligence & Tools
        Adapter["AI Adapter Factory"]
        Claude["Anthropic Claude Provider"]
        GPT["OpenAI GPT-4o Provider"]
        Gemini["Google Gemini Provider"]
        Mock["Mock AI Demo Provider"]
        Search["Web Search Tool (Serper / DDG)"]
        Scraper["URL Scraper & Paywall Detector"]
        DocEngine["Document & Audio Parser"]
    end

    Client -->|REST API| API
    API -->|SSE Token Stream| Client
    API --> DB
    API --> Cache
    API --> Storage
    API --> Adapter
    
    Adapter --> Claude
    Adapter --> GPT
    Adapter --> Gemini
    Adapter --> Mock
    
    Adapter --> Search
    Adapter --> Scraper
    API --> DocEngine
```

---

## 2. Key Architectural Decisions

### Dual-Mode Database Layer
- **Production Mode:** Connects to PostgreSQL using `pg.Pool` connection pooling with indexes on user, conversation, message, and session relations.
- **Zero-Config Local Dev Mode:** If PostgreSQL is unreachable or Docker is absent, the backend automatically transitions to an embedded ACID-compliant JSON store (`backend/data/db.json`). This guarantees that developers can immediately clone and run `npm run dev` with zero setup obstacles.

### Swappable AI Provider Adapter Pattern
All LLMs conform to a single unified interface:
```typescript
export interface AIProvider {
  name: string;
  streamChat(options: ChatStreamOptions): Promise<string>;
}
```
Supported providers:
- **Anthropic Claude:** Direct streaming via Messages API.
- **OpenAI:** Direct streaming via Chat Completions SSE.
- **Google Gemini:** Direct streaming via Generative Language API.
- **Mock AI (Demo Mode):** Emulates token streaming, web search tool execution, document citation, and code generation with 0 external API keys required.

### Autonomous Tool-Use Layer
- **Web Search Tool:** Extracts real-time search results, generates source cards, and returns clickable citations with domains and snippets.
- **URL Scraper Tool:** Safely reads user-pasted links, extracts core text using Cheerio, strips advertisements and boilerplate, enforces an 8-second timeout, and flags paywalled/inaccessible URLs gracefully.
- **Multimodal Document Grounding:** Extracts text from PDFs (`pdf-parse`), DOCX (`mammoth`), CSV (`csv-parse`), and plain text. Grounded text is dynamically injected into the model's context window.

### Resilient Session & Authentication
- **Access Tokens:** Signed short-lived JWTs (15 min expiry).
- **Refresh Tokens:** Cryptographically random tokens stored hashed in the database and delivered in secure, `httpOnly`, `SameSite=lax` cookies.
- **Lockout Mechanism:** Accounts are temporarily locked for 15 minutes after 5 consecutive failed login attempts to prevent brute-force attacks.
