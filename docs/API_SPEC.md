# API Specification - JD Varshan Chat Bot

Base URL: `http://localhost:4000/api`

---

## 1. Authentication Endpoints

### `POST /auth/register`
Creates a new user account.
- **Request Body:**
  ```json
  {
    "name": "JD Varshan",
    "email": "user@example.com",
    "password": "Password123!",
    "avatar_url": "https://..."
  }
  ```
- **Response (201):**
  ```json
  {
    "message": "Account created successfully.",
    "accessToken": "eyJhbGciOi...",
    "user": { "id": "...", "name": "...", "email": "..." }
  }
  ```

### `POST /auth/login`
Authenticates a user and sets the `refreshToken` cookie.
- **Request Body:**
  ```json
  {
    "email": "user@example.com",
    "password": "Password123!"
  }
  ```
- **Response (200):** Returns `accessToken` and `user` payload.
- **Error (423):** Account locked after 5 failed attempts.

### `POST /auth/refresh`
Rotates refresh token and issues a new access token.

### `POST /auth/forgot-password`
Generates an expiring password reset token.

### `POST /auth/reset-password`
Resets password using token.

---

## 2. Conversation Endpoints

### `GET /conversations`
Retrieves conversations for the authenticated user.
- **Query Params:** `?search=keyword`

### `POST /conversations`
Creates a new conversation.
- **Request Body:** `{ "title": "New Chat" }`

### `GET /conversations/:id`
Retrieves conversation details and all message history.

### `PATCH /conversations/:id`
Updates title or pinned status: `{ "title": "...", "pinned": true }`

### `DELETE /conversations/:id`
Deletes conversation and cascades messages.

### `GET /conversations/:id/export`
Exports chat history:
- `?format=json` (JSON format)
- `?format=markdown` (Markdown file download)

---

## 3. Streaming Chat Endpoint

### `POST /chat/stream`
Streams token-by-token responses using Server-Sent Events (SSE).
- **Request Body:**
  ```json
  {
    "conversationId": "uuid",
    "content": "Search latest news on AI agents",
    "model": "gpt-4o",
    "attachments": [],
    "toolsEnabled": true,
    "customApiKey": "optional"
  }
  ```
- **SSE Events:**
  - `event: user_message` - Confirmed user message stored in DB.
  - `event: tool_start` - Emitted when web search or scraper starts (`{ toolName, query }`).
  - `event: citation` - Emitted when search results are found (`{ title, url, snippet }`).
  - `event: token` - Streamed markdown token chunk (`{ token }`).
  - `event: done` - Generation complete with final message record.
  - `event: error` - Stream error payload.

---

## 4. File Upload & Audio Endpoints

### `POST /upload`
Multipart upload for images, PDFs, DOCX, CSV, audio.
- Automatically extracts document text server-side.
- Returns: `{ file_name, file_url, file_type, file_size, extracted_text }`

### `POST /audio/transcribe`
Transcribes uploaded audio files.
