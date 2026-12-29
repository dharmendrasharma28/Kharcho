/** Counts work that must not be cut short by an automatic app update. */
let count = 0
export const isBusy = () => count > 0
export async function whileBusy<T>(work: () => Promise<T>): Promise<T> {
  count += 1
  try {
    return await work()
  } finally {
    count -= 1
  }
}
