// Fetch every page before publishing history so older records remain eligible
// for personal bests and a failed page never becomes a complete history.
export async function loadAllTrainingHistory(fetchPage, params = {}) {
  const limit = 200;
  const records = new Map();
  const cursors = new Set();
  let page = 1;
  let cursor = "";
  while (true) {
    const response = await fetchPage({ ...params, limit, page, cursor, meta: true });
    const items = Array.isArray(response) ? response : response?.items;
    if (!Array.isArray(items)) throw new Error("No se pudo leer el historial completo.");
    const previousSize = records.size;
    items.forEach((training) => {
      const key = String(training._id || training.id || JSON.stringify(training));
      records.set(key, training);
    });
    const hasMore = Array.isArray(response)
      ? items.length === limit
      : response.hasMore ?? items.length === limit;
    if (!hasMore) return [...records.values()];
    if (!items.length || records.size === previousSize) {
      throw new Error("El historial no avanzó a la siguiente página.");
    }
    const nextCursor = !Array.isArray(response) && response.nextCursor;
    if (nextCursor) {
      if (cursors.has(nextCursor)) throw new Error("El historial repitió una página.");
      cursors.add(nextCursor);
      cursor = nextCursor;
    } else {
      cursor = "";
      page += 1;
    }
  }
}
