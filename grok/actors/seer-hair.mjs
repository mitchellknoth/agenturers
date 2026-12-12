// The front fall passes over the collarbone before dropping down the
// jacket. Leave the roots fixed where they disappear under the temple.
export function overCollar(path) {
  return path.map(([x, y, z]) => {
    const drop = Math.min(1, Math.max(0, (0.04 - y) / 0.73))
    return [x, y, z + 0.22 * drop * drop * (3 - 2 * drop)]
  })
}
