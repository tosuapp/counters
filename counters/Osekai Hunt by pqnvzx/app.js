import { selectMedal } from './medals.js';
import { connectSettings } from './tosu.js';
import { getProfile, PROFILE_TTL } from './osekai.js';

const element = (id) => document.getElementById(id);
const modeValues = {
  'All subcategories': 'any',
  'All Mode': 'all',
  'osu!': 'osu',
  Taiko: 'taiko',
  Catch: 'catch',
  Mania: 'mania'
};
const layoutValues = { Classic: 'classic', Compact: 'compact', Horizontal: 'wide' };
const refreshInterval = PROFILE_TTL;
const expiryInterval = 60 * 60000;
let settings = {
  userId: 0,
  backgroundTransparency: 4,
  category: 'Hush-Hush',
  subcategory: 'All subcategories',
  layout: 'Compact',
  solutionText: 'Short',
  animations: true,
  navigationButtons: true,
  selectedMedalId: 0
};
let profile = null;
let selection = null;
let lastSync = 0;
let lastImageId = '';
let profileError = '';
let settingsError = '';
let fetchController = null;
let refreshTimer = null;
let saving = false;
let generation = 0;
let detectedUserId = 0;
let accountTimer;
let accountController;
let watchingAccount = false;
let stopped = false;

function currentUserId() {
  return Number(settings.userId) || detectedUserId;
}

function fitCard() {
  const card = document.querySelector('.card');
  const scale = Math.min(
    1,
    Math.max(1, innerWidth - 24) / card.offsetWidth,
    Math.max(1, innerHeight - 24) / card.offsetHeight
  );
  card.style.transform = `scale(${scale})`;
}
new ResizeObserver(fitCard).observe(document.querySelector('.card'));
window.addEventListener('resize', fitCard);

function plainSolution(html) {
  if (!html) return 'No solution published on Osekai yet.';
  const document = new DOMParser().parseFromString(html, 'text/html');
  document.querySelectorAll('script, style, iframe').forEach((node) => node.remove());
  document.querySelectorAll('br').forEach((node) => node.replaceWith('\n'));
  document.querySelectorAll('p, li, solution-note, div').forEach((node) => node.append('\n'));
  return document.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
}

function updateArtwork(medal) {
  const imageId = medal ? `${profile.user.id}:${medal.id}` : '';
  if (imageId === lastImageId) return;
  lastImageId = imageId;
  const image = element('image');
  image.onload = null;
  image.onerror = null;
  image.removeAttribute('src');
  image.hidden = true;
  element('symbol').hidden = false;
  if (medal && /^[a-zA-Z0-9_@.-]+\.png$/.test(medal.image)) {
    image.onload = () => {
      if (lastImageId !== imageId) return;
      image.hidden = false;
      element('symbol').hidden = true;
    };
    image.src = `https://inex.osekai.net/assets/medals/web/${encodeURIComponent(medal.image)}`;
  }
  element('hero').classList.remove('enter');
  void element('hero').offsetWidth;
  element('hero').classList.add('enter');
}

function render() {
  const value = Number(settings.backgroundTransparency ?? 4);
  const transparency = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 4;
  // Preserve the original F5 alpha exactly at the default setting.
  const alpha = transparency <= 4
    ? 1 - (transparency / 4) * (10 / 255)
    : (245 / 255) * ((100 - transparency) / 96);
  document.body.style.setProperty('--background-alpha', alpha);
  document.body.style.setProperty('--decoration-opacity', alpha / (245 / 255));
  document.body.classList.toggle('text-only', transparency === 100);
  const ready = profile && Date.now() - lastSync < expiryInterval;
  const mode = modeValues[settings.subcategory] || 'any';
  selection = ready
    ? selectMedal(profile, settings.category, mode, settings.selectedMedalId)
    : null;
  const medal = selection?.medal;
  document.body.dataset.layout = layoutValues[settings.layout] || 'compact';
  document.body.classList.toggle('still', settings.animations === false);
  element('user').textContent = ready ? profile.user.name : 'waiting for profile';
  element('total').textContent = ready
    ? `medals: ${selection.earned}/${selection.total}`
    : 'medals: —/—';
  element('category').textContent = settings.category;
  element('subcategory').textContent = settings.subcategory;
  element('count').textContent = ready
    ? `${selection.groupEarned} / ${selection.groupTotal}`
    : '— / —';
  element('remaining').textContent = ready
    ? `${selection.groupEarned} earned · ${selection.remaining} remaining`
    : 'Waiting for profile';
  element('categorySummary').textContent =
    ready && mode !== 'any'
      ? `Category total: ${selection.categoryEarned}/${selection.categoryTotal}`
      : '';
  element('progress').style.width =
    ready && selection.groupTotal
      ? `${(selection.groupEarned / selection.groupTotal) * 100}%`
      : '0%';
  element('name').textContent = !ready
    ? 'Osekai Hunt'
    : medal?.name || (selection.groupTotal ? 'Category complete!' : 'No medals');
  element('position').hidden = !medal;
  element('position').textContent = medal ? `#${selection.position} / ${selection.groupTotal}` : '';
  element('position').title = medal
    ? `Position in the selected Osekai list, including earned medals. Medal ID: ${medal.id}`
    : '';
  const fullSolution = medal ? plainSolution(medal.requirement) : '';
  element('description').textContent = !ready
    ? 'Open osu! with tosu running, or set a user ID in tosu settings.'
    : medal
      ? fullSolution
      : selection.groupTotal
        ? 'Choose another category in tosu settings.'
        : 'No medals match this category and game mode.';
  element('description').title = fullSolution;
  element('description').style.whiteSpace =
    settings.solutionText === 'Full' ? 'pre-line' : 'normal';
  element('description').hidden = Boolean(medal) && settings.solutionText === 'Hidden';
  element('stable').hidden = !medal?.stable;
  element('lazer').hidden = !medal?.lazer;
  element('mods').hidden = !medal?.mods;
  element('mods').textContent = medal?.mods ? `Mods: ${medal.mods}` : '';
  element('maps').hidden = !medal;
  if (medal)
    element('maps').href =
      `https://inex.osekai.net/medals/${encodeURIComponent(medal.name)}#medal_beatmaps_panel`;
  else element('maps').removeAttribute('href');
  element('navigation').hidden = settings.navigationButtons === false;
  element('previous').disabled = saving || !ready || selection.remaining < 2;
  element('next').disabled = saving || !ready || selection.remaining < 2;
  element('error').textContent = [settingsError, profileError].filter(Boolean).join(' ');
  updateArtwork(medal);
}

async function loadProfile() {
  clearTimeout(refreshTimer);
  fetchController?.abort();
  const requestGeneration = ++generation;
  const userId = currentUserId();
  if (!Number.isSafeInteger(userId) || userId < 1) {
    profile = null;
    profileError = 'Waiting for an osu! account. You can also set a user ID in tosu settings.';
    render();
    return;
  }
  fetchController = new AbortController();
  const controller = fetchController;
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const result = await getProfile(userId, controller.signal);
    if (requestGeneration !== generation) return;
    profile = result.profile;
    lastSync = result.savedAt;
    profileError = '';
  } catch (error) {
    if (requestGeneration !== generation) return;
    profileError = error.name === 'AbortError' ? 'Osekai request timed out.' : error.message;
    if (profile) profileError += ' Showing the last successful sync until it expires.';
  } finally {
    clearTimeout(timeout);
    if (requestGeneration === generation) {
      fetchController = null;
      render();
      const delay = profileError
        ? refreshInterval
        : Math.max(1000, lastSync + refreshInterval - Date.now());
      refreshTimer = setTimeout(loadProfile, delay);
    }
  }
}

const connection = connectSettings(
  (nextSettings) => {
    const previousUser = Number(settings.userId);
    settings = { ...settings, ...nextSettings };
    if (!watchingAccount) {
      watchingAccount = true;
      watchAccount();
    }
    if (previousUser !== Number(settings.userId)) {
      profile = null;
      lastSync = 0;
      profileError = '';
      loadProfile();
    } else if (!profile && !fetchController && !refreshTimer) {
      loadProfile();
    }
    render();
  },
  (message) => {
    settingsError = message;
    render();
  }
);

async function navigate(direction) {
  if (saving || !selection?.medal || selection.remaining < 2) return;
  const next = selectMedal(
    profile,
    settings.category,
    modeValues[settings.subcategory] || 'any',
    selection.medal.id,
    direction
  );
  const userId = currentUserId();
  const category = settings.category;
  saving = true;
  render();
  try {
    await connection.saveTarget(next.medal.id);
    if (currentUserId() === userId && settings.category === category)
      settings.selectedMedalId = next.medal.id;
    settingsError = '';
  } catch (error) {
    settingsError = error.message;
  } finally {
    saving = false;
    render();
  }
}

// Browser sources block popups. Copy the destination in OBS instead of
// navigating the source itself, which would replace the on-stream overlay.
let mapsFeedbackTimer;
element('maps').addEventListener('click', async (event) => {
  if (!window.obsstudio) return;
  event.preventDefault();
  const url = element('maps').href;
  const field = element('maps-url');
  const feedback = element('maps-feedback');
  clearTimeout(mapsFeedbackTimer);
  feedback.hidden = false;
  field.value = url;
  let copied = false;
  try {
    await navigator.clipboard.writeText(url);
    copied = true;
  } catch {
    field.hidden = false;
    field.focus();
    field.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      /* Manual copy remains available. */
    }
  }
  field.hidden = copied;
  element('maps-status').textContent = copied
    ? 'Maps link copied. Paste it into your browser.'
    : 'Press Ctrl+C, then paste this link into your browser.';
  if (copied)
    mapsFeedbackTimer = setTimeout(() => {
      feedback.hidden = true;
    }, 5000);
});
if (window.obsstudio) {
  element('maps').textContent = 'Copy maps';
  element('maps').title = 'Copy suggested maps link for your browser';
}

element('previous').addEventListener('click', () => navigate(-1));
element('next').addEventListener('click', () => navigate(1));
document.addEventListener('keydown', (event) => {
  if (!event.ctrlKey || !event.altKey || event.repeat || !['KeyN', 'KeyP'].includes(event.code))
    return;
  event.preventDefault();
  navigate(event.code === 'KeyP' ? -1 : 1);
});
window.addEventListener('pagehide', () => {
  stopped = true;
  generation++;
  fetchController?.abort();
  clearTimeout(refreshTimer);
  clearTimeout(mapsFeedbackTimer);
  clearTimeout(accountTimer);
  accountController?.abort();
});
render();

// Poll a local snapshot rather than opening a second state-stream socket.
async function watchAccount() {
  if (Number(settings.userId) === 0) {
    accountController = new AbortController();
    const timeout = setTimeout(() => accountController.abort(), 5000);
    let id = 0;
    try {
      const response = await fetch('/json/v2', { signal: accountController.signal });
      if (response.ok) id = Number((await response.json()).profile?.id) || 0;
    } catch {
      // tosu has no profile when osu! is closed or disconnected.
    } finally {
      clearTimeout(timeout);
    }
    if (!stopped && Number(settings.userId) === 0 && id !== detectedUserId) {
      detectedUserId = id;
      profile = null;
      lastSync = 0;
      loadProfile();
    }
  }
  if (!stopped) accountTimer = setTimeout(watchAccount, 10000);
}
