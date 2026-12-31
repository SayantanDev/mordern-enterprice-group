const SIDE_ORDER = ['ALL', 'ONE', 'TWO', 'THREE', 'FOUR'];
const SIDE_RX = /^(.*?)\b(ALL|ONE|TWO|THREE|FOUR)\s+SIDES?\b(.*)$/i;

/**
 * Orders items that differ only by side ("NORMAL POLISH ALL SIDE (8MM)") as
 * All, One, Two, Three, Four, then by thickness. Each family is kept together
 * where its first item was; every other item keeps its position.
 */
export function sortItemsBySide<T extends { name?: string }>(items: T[]): T[] {
  type Entry = { item: T; side: number; rest: string };
  const families = new Map<string, Entry[]>();
  const slots: Array<T | Entry[]> = [];

  for (const item of items) {
    const match = SIDE_RX.exec(String(item.name || ''));
    if (!match) {
      slots.push(item);
      continue;
    }
    const key = match[1].trim().replace(/\s+/g, ' ').toUpperCase();
    let family = families.get(key);
    if (!family) {
      family = [];
      families.set(key, family);
      slots.push(family);
    }
    family.push({
      item,
      side: SIDE_ORDER.indexOf(match[2].toUpperCase()),
      rest: match[3].replace(/\s+/g, ''),
    });
  }

  return slots.flatMap((slot) =>
    Array.isArray(slot)
      ? slot
          .sort(
            (a, b) =>
              a.side - b.side ||
              a.rest.localeCompare(b.rest, 'en', { numeric: true }),
          )
          .map((entry) => entry.item)
      : [slot],
  );
}
