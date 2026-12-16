import { db } from './index.js';
import { hashPassword } from '../utils/security.js';

async function seed() {
  console.log('[Seed] Starting database seeding...');
  await db.init();

  const demoEmail = 'demo@jdvarshan.ai';
  let user = await db.getUserByEmail(demoEmail);

  if (!user) {
    const password_hash = await hashPassword('Password123!');
    user = await db.createUser({
      name: 'JD Varshan (Demo User)',
      email: demoEmail,
      password_hash,
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
      email_verified: true,
      failed_login_attempts: 0,
    });
    console.log(`[Seed] Created demo user: ${demoEmail}`);
  } else {
    console.log(`[Seed] Demo user already exists: ${demoEmail}`);
  }

  // Conversation 1: High-Performance React Architecture
  const conv1 = await db.createConversation(user.id, 'React 19 & TypeScript State Patterns');
  await db.updateConversation(conv1.id, user.id, { pinned: true });

  await db.createMessage({
    conversation_id: conv1.id,
    role: 'user',
    content: 'What are the modern state management patterns recommended for React 19 apps with Server Actions?',
  });

  await db.createMessage({
    conversation_id: conv1.id,
    role: 'assistant',
    content: `In React 19, state management has evolved to place server state and client state into clearly delineated boundaries:

### 1. Server State vs. Client UI State
- **Server State:** Handled natively with React 19 **Actions**, \`useActionState\`, and optimistic updates via \`useOptimistic\`.
- **Client UI State:** Handled via lightweight micro-stores like **Zustand** or **Jotai** for ephemeral UI state (modals, active drawer, theme).

### 2. Implementation Pattern Example

\`\`\`typescript
import { useActionState, useOptimistic } from 'react';

interface ChatItem {
  id: string;
  text: string;
  sending?: boolean;
}

export function ChatFeed({ initialItems }: { initialItems: ChatItem[] }) {
  const [items, formAction, isPending] = useActionState(
    async (prevItems: ChatItem[], formData: FormData) => {
      const message = formData.get('message') as string;
      const saved = await api.sendMessage({ text: message });
      return [...prevItems, saved];
    },
    initialItems
  );

  const [optimisticItems, setOptimistic] = useOptimistic(
    items,
    (state, newText: string) => [
      ...state,
      { id: 'temp-' + Date.now(), text: newText, sending: true }
    ]
  );

  return (
    <div className="space-y-3">
      {optimisticItems.map(item => (
        <div key={item.id} className={item.sending ? 'opacity-60 italic' : ''}>
          {item.text}
        </div>
      ))}
    </div>
  );
}
\`\`\`

### Key Benefits:
- **No boilerplate:** Removes unnecessary Redux/thunk ceremony for standard form mutations.
- **Instant feedback:** \`useOptimistic\` eliminates perceived latency on mobile connections.`,
  });

  // Conversation 2: Web-Aware Search with Citations
  const conv2 = await db.createConversation(user.id, 'Autonomous AI Agent Architectures 2026');
  await db.createMessage({
    conversation_id: conv2.id,
    role: 'user',
    content: 'Can you search and summarize the key advancements in AI agent orchestration frameworks?',
  });

  await db.createMessage({
    conversation_id: conv2.id,
    role: 'assistant',
    content: `Based on live searches across developer specifications and documentation:

Recent AI agent orchestration in 2026 focuses heavily on:
1. **Deterministic Tool Use:** Moving beyond naive prompt chaining to structured tool calling schemas with verifiable execution contracts.
2. **Context Compaction:** Autonomous memory summarization techniques that keep reasoning traces lean and budget-friendly.
3. **Multi-Agent Verification:** Deploying specialized subagents to perform validation passes prior to committing side effects.`,
    citations: [
      {
        title: 'DeepMind Agentic Systems & Multi-Agent Frameworks',
        url: 'https://deepmind.google/technologies/gemini/',
        snippet: 'Exploration of multimodal reasoning, long-horizon planning, and tool-augmented intelligence.',
      },
      {
        title: 'Anthropic Claude Architecture & Tool Use Documentation',
        url: 'https://docs.anthropic.com/en/docs/build-with-claude/tool-use',
        snippet: 'Comprehensive specification for function calling, structured outputs, and streaming tool calls.',
      },
    ],
  });

  // Conversation 3: Document Grounded Q&A
  const conv3 = await db.createConversation(user.id, 'Q3 Strategy Document Analysis');
  await db.createMessage({
    conversation_id: conv3.id,
    role: 'user',
    content: 'Analyze the attached Q3 Product Roadmap and summarize our key deliverables.',
    attachments: [
      {
        id: 'sample-doc-1',
        file_name: 'Q3_Strategy_Roadmap.docx',
        file_url: '/uploads/sample_strategy.docx',
        file_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        file_size: 48500,
        extracted_text: 'Q3 Strategic Objectives: 1. Deploy JD Varshan Chat Bot into production with sub-50ms token latency. 2. Integrate multimodal vision and PDF grounding. 3. Expand enterprise security with role-based auth and rate limiting.',
        created_at: new Date().toISOString(),
      },
    ],
  });

  await db.createMessage({
    conversation_id: conv3.id,
    role: 'assistant',
    content: `### 📄 Grounded Document Review: **Q3_Strategy_Roadmap.docx**

Based on the verified text extracted from \`Q3_Strategy_Roadmap.docx\` (48.5 KB), here are your primary deliverables:

1. **High-Performance Deployment:** Launch the **JD Varshan Chat Bot** into production targeting ultra-low token delivery latency (<50ms).
2. **Multimodal Expansion:** Deliver complete document grounding (PDF, DOCX, CSV) and vision analysis for media attachments.
3. **Enterprise Hardening:** Enforce strict rate-limiting, lockout protections, and isolated user sessions.`,
  });

  console.log('[Seed] Seeding completed successfully! 3 sample conversations generated.');
}

seed().catch(err => {
  console.error('[Seed] Error during seeding:', err);
  process.exit(1);
});
