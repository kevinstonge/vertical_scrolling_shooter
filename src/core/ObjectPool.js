/**
 * Simple object pool. create() builds a fresh instance; reset() prepares for reuse.
 * @template T
 */
export class ObjectPool {
  /**
   * @param {() => T} factory
   * @param {(obj: T) => void} [reset]
   * @param {number} [initial=0]
   */
  constructor(factory, reset, initial = 0) {
    this._factory = factory;
    this._reset = reset ?? (() => {});
    /** @type {T[]} */
    this._free = [];
    /** @type {Set<T>} */
    this._active = new Set();

    for (let i = 0; i < initial; i++) {
      this._free.push(factory());
    }
  }

  /** @returns {T} */
  acquire() {
    const obj = this._free.pop() ?? this._factory();
    this._reset(obj);
    this._active.add(obj);
    return obj;
  }

  /**
   * @param {T} obj
   */
  release(obj) {
    if (!this._active.has(obj)) return;
    this._active.delete(obj);
    this._free.push(obj);
  }

  /** @returns {IterableIterator<T>} */
  active() {
    return this._active.values();
  }

  get activeCount() {
    return this._active.size;
  }

  /**
   * @param {(obj: T) => void} fn
   */
  forEachActive(fn) {
    for (const obj of this._active) fn(obj);
  }

  /**
   * Release every active object (after optional onRelease).
   * @param {(obj: T) => void} [onRelease]
   */
  releaseAll(onRelease) {
    for (const obj of [...this._active]) {
      onRelease?.(obj);
      this.release(obj);
    }
  }
}
