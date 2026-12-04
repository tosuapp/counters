export const categories = [
  'Hush-Hush',
  'Hush-Hush (Expert)',
  'Beatmap Packs',
  'Mod Introduction',
  'Beatmap Spotlights',
  'Beatmap Challenge Packs',
  'Skill & Dedication'
];
const modes = ['all', 'osu', 'taiko', 'catch', 'mania'];

export function parseProfile(response, userId) {
  const content = response?.content;
  if (!response?.success || Number(content?.User?.id) !== userId) {
    throw new Error('Osekai could not find this user. Check the numeric osu! ID.');
  }
  if (
    !Array.isArray(content.Medals) ||
    !content.Medals.length ||
    !Array.isArray(content.User.user_achievements)
  ) {
    throw new Error('Osekai returned an incomplete medal list.');
  }
  const owned = content.User.user_achievements.map((item) => Number(item.achievement_id));
  if (!owned.every((id) => Number.isSafeInteger(id) && id > 0)) {
    throw new Error('Osekai returned invalid achievement IDs.');
  }
  const seen = new Set();
  const medals = content.Medals.map((item) => {
    const id = Number(item.Medal_ID);
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      seen.has(id) ||
      typeof item.Name !== 'string' ||
      typeof item.Grouping !== 'string'
    ) {
      throw new Error('Osekai returned an invalid medal catalogue.');
    }
    seen.add(id);
    return {
      id,
      name: item.Name,
      category: item.Grouping,
      mode: item.Gamemode === 'fruits' ? 'catch' : item.Gamemode || 'all',
      order: Number(item.Ordering) || 0,
      requirement: String(item.Solution || item.Instructions || ''),
      mods: String(item.Mods || ''),
      image: String(item.Link || '')
        .split('/')
        .pop(),
      stable: Number(item.Supports_Stable) === 1,
      lazer: Number(item.Supports_Lazer) === 1
    };
  });
  medals.sort(
    (left, right) =>
      categories.indexOf(left.category) - categories.indexOf(right.category) ||
      modes.indexOf(left.mode) - modes.indexOf(right.mode) ||
      left.order - right.order ||
      left.id - right.id
  );
  return {
    user: { id: userId, name: String(content.User.username || userId) },
    medals,
    owned: [...new Set(owned)]
  };
}

export function selectMedal(profile, category, mode, targetId = 0, direction = 0) {
  const earned = new Set(profile.owned);
  const categoryMedals = profile.medals.filter(
    (medal) => category === 'All' || medal.category === category
  );
  const group = categoryMedals.filter((medal) => mode === 'any' || medal.mode === mode);
  const remaining = group.filter((medal) => !earned.has(medal.id));
  let index = remaining.findIndex((medal) => medal.id === Number(targetId));
  if (index < 0) index = 0;
  if (direction && remaining.length) {
    index = (index + Math.sign(direction) + remaining.length) % remaining.length;
  }
  const medal = remaining[index] || null;
  return {
    medal,
    position: medal ? group.findIndex((item) => item.id === medal.id) + 1 : null,
    total: profile.medals.length,
    earned: profile.medals.filter((item) => earned.has(item.id)).length,
    groupTotal: group.length,
    groupEarned: group.filter((item) => earned.has(item.id)).length,
    categoryTotal: categoryMedals.length,
    categoryEarned: categoryMedals.filter((item) => earned.has(item.id)).length,
    remaining: remaining.length
  };
}
