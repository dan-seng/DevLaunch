import { isRepositoryEvidencePath, repositoryEvidenceWeight } from "../lib/repository-evidence";

export interface RepositoryEvidenceRef {
  path: string;
  startLine: number;
  endLine: number;
  score: number;
}

interface IndexedChunk extends RepositoryEvidenceRef {
  length: number;
  terms: Map<string, number>;
  pathTerms: Set<string>;
}

interface SearchIndex {
  chunks: IndexedChunk[];
  postings: Map<string, { chunkIndex: number; frequency: number }[]>;
  documentFrequency: Map<string, number>;
  chunksByPath: Map<string, number[]>;
  averageLength: number;
}

const CHUNK_LINES = 72;
const CHUNK_OVERLAP = 12;
const MAX_CHUNK_CHARS = 7000;
const MAX_TERMS_PER_CHUNK = 100;
const STOP_WORDS = new Set([
  "about", "after", "again", "all", "also", "and", "any", "are", "because", "been", "before", "being", "between", "both", "but", "can", "could", "does", "doing", "each", "for", "from", "get", "got", "have", "here", "how", "into", "its", "just", "like", "more", "most", "not", "only", "other", "our", "out", "over", "same", "should", "some", "such", "than", "that", "the", "their", "them", "then", "there", "these", "they", "this", "through", "what", "when", "where", "which", "while", "who", "will", "with", "would", "you", "your",
]);
const QUERY_SYNONYMS: Record<string, string[]> = {
  auth: ["authentication", "authorization", "login", "signin", "session", "token"],
  authentication: ["auth", "authorization", "login", "signin", "session", "token"],
  authorization: ["auth", "authentication", "permission", "role", "policy"],
  login: ["auth", "authentication", "signin", "session", "password", "token"],
  route: ["endpoint", "handler", "controller", "router"],
  endpoint: ["route", "handler", "controller", "router"],
  database: ["db", "schema", "model", "query", "storage"],
  storage: ["database", "db", "schema", "model", "query"],
  frontend: ["ui", "component", "page", "screen"],
  interface: ["ui", "component", "page", "screen"],
  test: ["tests", "spec", "jest", "vitest"],
};

function tokenize(value: string): string[] {
  const terms: string[] = [];
  for (const match of value.matchAll(/[A-Za-z_$][A-Za-z0-9_$-]*/g)) {
    const rawToken = match[0];
    const token = rawToken.toLowerCase();
    if (token.length > 1 && !STOP_WORDS.has(token)) terms.push(token);
    const parts = rawToken.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[-_$\s]/g);
    for (const part of parts) if (part.length > 2 && !STOP_WORDS.has(part)) terms.push(part);
  }
  return terms;
}

function addCounts(target: Map<string, number>, terms: string[]) {
  for (const term of terms) target.set(term, (target.get(term) ?? 0) + 1);
}

function makeChunks(path: string, content: string): Omit<IndexedChunk, "score">[] {
  const lines = content.split(/\r?\n/);
  const pathTerms = new Set(tokenize(path));
  const chunks: Omit<IndexedChunk, "score">[] = [];
  const step = CHUNK_LINES - CHUNK_OVERLAP;

  for (let offset = 0; offset < lines.length; offset += step) {
    const terms = new Map<string, number>();
    addCounts(terms, [...pathTerms]);
    let textLength = 0;
    let endLine = offset;
    for (let line = offset; line < Math.min(lines.length, offset + CHUNK_LINES); line++) {
      const excerpt = lines[line].slice(0, 800);
      if (textLength + excerpt.length > MAX_CHUNK_CHARS && endLine > offset) break;
      addCounts(terms, tokenize(excerpt));
      textLength += excerpt.length;
      endLine = line + 1;
      if (textLength >= MAX_CHUNK_CHARS) break;
    }
    if (endLine === offset) continue;
    const trimmedTerms = new Map([...terms.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_TERMS_PER_CHUNK));
    chunks.push({ path, startLine: offset + 1, endLine, length: Math.max(1, textLength / 5), terms: trimmedTerms, pathTerms });
    if (offset + CHUNK_LINES >= lines.length) break;
  }
  return chunks;
}

export class RepositoryIndexService {
  private indexes = new Map<string, SearchIndex>();

  hasIndex(analysisId: string) {
    return this.indexes.has(analysisId);
  }

  buildIndex(analysisId: string, files: { path: string; content: string | null }[]) {
    const chunks: IndexedChunk[] = [];
    const chunksByPath = new Map<string, number[]>();
    for (const file of files) {
      if (!file.content || !isRepositoryEvidencePath(file.path) || file.content.includes("\0")) continue;
      for (const chunk of makeChunks(file.path, file.content)) {
        const index = chunks.length;
        chunks.push({ ...chunk, score: 0 });
        const fileChunks = chunksByPath.get(file.path) ?? [];
        fileChunks.push(index);
        chunksByPath.set(file.path, fileChunks);
      }
    }

    const postings = new Map<string, { chunkIndex: number; frequency: number }[]>();
    const documentFrequency = new Map<string, number>();
    chunks.forEach((chunk, chunkIndex) => {
      for (const [term, frequency] of chunk.terms) {
        const entries = postings.get(term) ?? [];
        entries.push({ chunkIndex, frequency });
        postings.set(term, entries);
        documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
      }
    });
    const averageLength = chunks.length ? chunks.reduce((sum, chunk) => sum + chunk.length, 0) / chunks.length : 1;
    this.indexes.set(analysisId, { chunks, postings, documentFrequency, chunksByPath, averageLength });
  }

  query(analysisId: string, question: string, options: { limit?: number; preferredPaths?: string[] } = {}): RepositoryEvidenceRef[] {
    const index = this.indexes.get(analysisId);
    if (!index) return [];
    const queryTerms = new Set(tokenize(question));
    for (const term of [...queryTerms]) for (const synonym of QUERY_SYNONYMS[term] ?? []) queryTerms.add(synonym);
    const scores = new Map<number, number>();
    const totalChunks = index.chunks.length;
    for (const term of queryTerms) {
      const entries = index.postings.get(term);
      if (!entries) continue;
      const frequency = index.documentFrequency.get(term) ?? 0;
      const inverseFrequency = Math.log(1 + (totalChunks - frequency + 0.5) / (frequency + 0.5));
      for (const posting of entries) {
        const chunk = index.chunks[posting.chunkIndex];
        const denominator = posting.frequency + 1.2 * (0.25 + 0.75 * chunk.length / index.averageLength);
        const bm25 = inverseFrequency * (posting.frequency * 2.2) / denominator;
        const pathBoost = chunk.pathTerms.has(term) ? 3.5 : 0;
        scores.set(posting.chunkIndex, (scores.get(posting.chunkIndex) ?? 0) + bm25 + pathBoost);
      }
    }

    for (const path of options.preferredPaths ?? []) {
      for (const chunkIndex of index.chunksByPath.get(path) ?? []) {
        scores.set(chunkIndex, (scores.get(chunkIndex) ?? 0) + 0.5);
      }
    }

    const maxPerFile = options.preferredPaths?.length ? 2 : 3;
    const perFile = new Map<string, number>();
    const results: RepositoryEvidenceRef[] = [];
    const ranked = [...scores.entries()].map(([chunkIndex, score]) => [chunkIndex, score * repositoryEvidenceWeight(index.chunks[chunkIndex].path)] as const);
    for (const [chunkIndex, score] of ranked.sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
      const chunk = index.chunks[chunkIndex];
      const count = perFile.get(chunk.path) ?? 0;
      if (count >= maxPerFile) continue;
      perFile.set(chunk.path, count + 1);
      results.push({ path: chunk.path, startLine: chunk.startLine, endLine: chunk.endLine, score });
      if (results.length >= (options.limit ?? 10)) break;
    }
    return results;
  }

  deleteIndex(analysisId: string) {
    this.indexes.delete(analysisId);
  }
}

export const repositoryIndexService = new RepositoryIndexService();
