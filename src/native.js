// The bridge between the page and iPhone features. In a normal browser it does nothing.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications as L } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';

if (Capacitor.isNativePlatform()) {
  const TIMER = 900;
  let turn = Promise.resolve();
  window.Native = {
    save: (value) => Preferences.set({ key: 'rhythm', value }),
    load: async () => (await Preferences.get({ key: 'rhythm' })).value,
    share: (text) => Share.share({ title: 'Rhythm backup', text }),
    allow: async () => (await L.requestPermissions()).display === 'granted',
    // replaces every waiting block reminder; one run at a time so two can't overlap
    remind: (list) => (turn = turn.catch(() => {}).then(async () => {
      const old = (await L.getPending()).notifications.filter((n) => n.id !== TIMER);
      if (old.length) await L.cancel({ notifications: old.map(({ id }) => ({ id })) });
      if (list.length) await L.schedule({ notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at } })) });
    })),
    timer: async (at) => {
      if (!at) return L.cancel({ notifications: [{ id: TIMER }] });
      if ((await L.requestPermissions()).display === 'granted') await L.schedule({ notifications: [{ id: TIMER, title: 'Focus done', body: 'Take five. Stand up.', schedule: { at } }] });
    },
  };
}
