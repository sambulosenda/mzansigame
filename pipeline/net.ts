export async function retry<T>(run: () => Promise<T>, tries = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if (attempt === tries) throw error
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt))
    }
  }
}
