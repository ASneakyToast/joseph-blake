// Seed random generator
function splitMix(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return ((t = t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

export function seededRandom(seed: number): number {
  return splitMix(seed)();
}

export function shuffle<T>(array: T[], seed: number = 0): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    let j: number;
    if (seed === 0) {
      j = Math.floor(Math.random() * (i + 1));
    } else {
      const rng = seededRandom(seed);
      j = Math.floor(rng * (i + 1));
    }
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function slugify(str: string | number): string {
  return String(str)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function csvStringToArray(simpleCSV: string): string[] {
  return simpleCSV.split(',').map((item) => item.trim());
}
