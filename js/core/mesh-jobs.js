// One request in flight per worker. A later revision of the same mesh
// supersedes both pending work and a stale result already on its way back.
// Returning false lets a caller use its local path (e.g. Node or file URLs).
export class MeshJobs {
  constructor(url) {
    this.url = url;
    this.pending = new Map();
    this.disabled = typeof Worker === 'undefined';
  }
  submit(key, data, apply) {
    if (this.disabled) return false;
    if (!this.worker) {
      try {
        this.worker = new Worker(this.url, {type:'module'});
      } catch {
        this.disabled = true;
        return false;
      }
      this.worker.onmessage = e => this.finish(e.data);
      this.worker.onmessageerror = this.worker.onerror = () => this.fail();
    }
    this.pending.set(key, { key, data, apply });
    this.next();
    return true;
  }
  next() {
    if (this.active || !this.pending.size) return;
    this.active = this.pending.values().next().value;
    this.pending.delete(this.active.key);
    try { this.worker.postMessage(this.active.data); }
    catch { this.fail(); }
  }
  finish(result) {
    const job = this.active;
    if (!job) return;
    this.active = null;
    const stale = this.pending.has(job.key);
    this.next();
    if (!stale) job.apply(result);
  }
  fail() {
    this.disabled = true;
    this.worker?.terminate();
    const jobs = new Map(this.pending);
    if (this.active && !jobs.has(this.active.key)) jobs.set(this.active.key, this.active);
    this.active = null;
    this.pending.clear();
    for (const {apply} of jobs.values()) apply(null);
  }
}
