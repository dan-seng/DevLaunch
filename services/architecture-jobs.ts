import { Worker } from "node:worker_threads";
import { createHash } from "node:crypto";
import { version as compilerVersion } from "typescript/package.json";
import { ANALYZER_VERSION } from "../lib/architecture/version";
import type { RepositorySnapshot } from "../lib/repository-snapshot";
import type { ArchitectureGraph } from "../lib/architecture/types";
import type { ArchitectureJobResponse } from "../lib/architecture/job-types";

interface Job {
  key: string;
  response: ArchitectureJobResponse;
  root: string;
  snapshot: RepositorySnapshot;
  worker?: Worker;
  timer?: ReturnType<typeof setTimeout>;
  expires: number;
  bytes: number;
  done: Promise<void>;
  finish: () => void;
}
interface Options {
  workerPath?: string;
  concurrency?: number;
  queueSize?: number;
  timeoutMs?: number;
  ttlMs?: number;
  maxJobs?: number;
  maxCacheBytes?: number;
}
export class QueueFullError extends Error {}

export class ArchitectureJobs {
  private jobs = new Map<string, Job>();
  private active = 0;
  private disposed = false;
  private options: Required<Options>;
  constructor(options: Options = {}) {
    this.options = {
      workerPath: "./.architecture-worker/lib/architecture/worker.js",
      concurrency: 2, queueSize: 8, timeoutMs: 20000, ttlMs: 10 * 60 * 1000,
      maxJobs: 16, maxCacheBytes: 48 * 1024 * 1024, ...options,
    };
  }
  private key(snapshot: RepositorySnapshot) {
    return createHash("sha256").update(JSON.stringify([ANALYZER_VERSION, compilerVersion, snapshot.repositoryId,
      snapshot.revision, [...snapshot.files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0), snapshot.partial, snapshot.skipped])).digest("hex");
  }
  private sweep() {
    const now = Date.now();
    for (const [id, job] of this.jobs) if (!job.worker && job.response.status !== "queued" && job.expires < now) this.jobs.delete(id);
    let bytes = [...this.jobs.values()].reduce((sum, job) => sum + job.bytes, 0);
    for (const [id, job] of this.jobs) {
      if (this.jobs.size < this.options.maxJobs && bytes <= this.options.maxCacheBytes) break;
      if (!job.worker && job.response.status !== "queued") { this.jobs.delete(id); bytes -= job.bytes; }
    }
  }
  get(id: string, snapshot: RepositorySnapshot): ArchitectureJobResponse {
    this.sweep();
    const job = this.jobs.get(id);
    return job?.key === this.key(snapshot) ? job.response : { analysisId: id, revision: snapshot.revision, status: "idle" };
  }
  start(id: string, root: string, snapshot: RepositorySnapshot, retry = false): ArchitectureJobResponse {
    this.sweep();
    const key = this.key(snapshot);
    const existing = this.jobs.get(id);
    if (existing?.key === key && (!retry || ["queued", "running"].includes(existing.response.status))) return existing.response;
    if (existing) this.cancel(id);
    const queued = [...this.jobs.values()].filter((job) => job.response.status === "queued").length;
    if ((this.active >= this.options.concurrency && queued >= this.options.queueSize) || this.jobs.size >= this.options.maxJobs) {
      throw new QueueFullError("Architecture analysis is busy. Please try again shortly.");
    }
    let finish = () => {};
    const done = new Promise<void>((resolve) => { finish = resolve; });
    const job: Job = {
      key, root, snapshot, done, finish, bytes: 0, expires: Date.now() + this.options.ttlMs,
      response: { analysisId: id, revision: snapshot.revision, status: "queued" },
    };
    this.jobs.set(id, job);
    this.pump();
    return job.response;
  }
  async wait(id: string): Promise<ArchitectureJobResponse | undefined> {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    await job.done;
    return job.response;
  }
  cancel(id: string) {
    const job = this.jobs.get(id);
    if (!job) return;
    this.jobs.delete(id);
    job.response = { analysisId: id, revision: job.snapshot.revision, status: "failed", error: "Analysis session was removed or replaced." };
    if (job.timer) clearTimeout(job.timer);
    job.finish();
    if (job.worker) void job.worker.terminate();
    this.pump();
  }
  dispose() { this.disposed = true; for (const id of [...this.jobs.keys()]) this.cancel(id); }
  private pump() {
    if (this.disposed) return;
    for (const job of this.jobs.values()) {
      if (this.active >= this.options.concurrency) break;
      if (job.response.status !== "queued") continue;
      this.run(job);
    }
  }
  private run(job: Job) {
    job.response = { ...job.response, status: "running" };
    this.active++;
    let worker: Worker;
    try {
      worker = new Worker(this.options.workerPath, {
        workerData: { root: job.root, snapshot: job.snapshot },
        resourceLimits: { maxOldGenerationSizeMb: 256, stackSizeMb: 4 },
      });
      job.worker = worker;
    } catch {
      this.active--;
      this.fail(job, "The analysis worker could not start. Check the server worker build.");
      return;
    }
    let settled = false;
    const settle = (graph?: ArchitectureGraph, error?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(job.timer);
      if (this.jobs.get(job.response.analysisId) !== job) return;
      const bytes = graph ? Buffer.byteLength(JSON.stringify(graph)) : 0;
      if (graph && graph.revision === job.snapshot.revision && graph.repositoryId === job.snapshot.repositoryId && bytes <= 24 * 1024 * 1024) {
        job.bytes = bytes;
        job.response = { analysisId: job.response.analysisId, revision: job.snapshot.revision, status: graph.partial ? "partial" : "ready", graph };
        job.expires = Date.now() + (graph.partial ? Math.min(this.options.ttlMs, 60000) : this.options.ttlMs);
        job.finish();
      } else this.fail(job, error ?? "The generated map exceeded the result limit or did not match this snapshot.");
    };
    job.timer = setTimeout(() => {
      settle(undefined, "Architecture analysis exceeded its time limit. Try a smaller repository.");
      void worker.terminate();
    }, this.options.timeoutMs);
    worker.once("message", (message: { graph?: ArchitectureGraph; error?: string }) => {
      settle(message.graph, message.error);
      void worker.terminate();
    });
    worker.once("error", () => settle(undefined, "The analysis worker failed or exceeded its memory limit."));
    worker.once("exit", () => {
      settle(undefined, "The analysis worker stopped before producing a map.");
      job.worker = undefined;
      this.active--;
      this.pump();
    });
  }
  private fail(job: Job, error: string) {
    job.response = { analysisId: job.response.analysisId, revision: job.snapshot.revision, status: "failed", error };
    job.expires = Date.now() + Math.min(this.options.ttlMs, 60000);
    job.finish();
  }
}

const globalJobs = globalThis as typeof globalThis & { devlaunchArchitectureJobs?: ArchitectureJobs };
export const architectureJobs = globalJobs.devlaunchArchitectureJobs ??= new ArchitectureJobs({ queueSize: process.env.VERCEL ? 0 : 8 });
