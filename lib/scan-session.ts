/** Invalidate pending camera work even if the user immediately returns. */
export function createScanSession() {
  let generation = 0;
  let locked = false;
  return {
    invalidate() { generation++; },
    async run(operation: (current: () => boolean) => Promise<void>) {
      if (locked) return;
      locked = true;
      const start = generation;
      try {
        await operation(() => generation === start);
      } finally {
        locked = false;
      }
    },
  };
}
