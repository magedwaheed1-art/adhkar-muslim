import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { AppSettings } from '../types';
import { getDefaultAdhanType } from './adhanAudio';
import { fetchPrayerTimes } from './prayer';
import { isInsideQuietHours, SHORT_REMINDER_ADHKAR } from './speech';

const NOTIFICATION_CHANNEL_ID = 'adhkar-reminders-v4';
const ADHAN_FULL_CHANNEL_ID = 'adhan-offline-full-v4';
const ADHAN_SHORT_CHANNEL_ID = 'adhan-offline-short-v4';
const PRAYER_LABELS: [keyof Awaited<ReturnType<typeof fetchPrayerTimes>>['timings'], string][] = [
  ['Fajr', 'الفجر'],
  ['Dhuhr', 'الظهر'],
  ['Asr', 'العصر'],
  ['Maghrib', 'المغرب'],
  ['Isha', 'العشاء'],
];

export function isNativeAndroid(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export async function getPlatformNotificationPermission(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    return (await LocalNotifications.checkPermissions()).display;
  }
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function requestPlatformNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display === 'granted' && isNativeAndroid()) {
      const exactAlarm = await LocalNotifications.checkExactNotificationSetting();
      if (exactAlarm.exact_alarm !== 'granted') {
        await LocalNotifications.changeExactNotificationSetting();
      }
    }
    return permission.display === 'granted';
  }

  if (typeof Notification === 'undefined') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function showPlatformNotification(title: string, body: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    if (isNativeAndroid()) {
      await createAndroidNotificationChannels();
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 900000 + (Date.now() % 100000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
          ...(isNativeAndroid()
            ? { channelId: NOTIFICATION_CHANNEL_ID, sound: 'adhan_alert' }
            : {}),
        },
      ],
    });
    return;
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    throw new Error('Web notification permission is not granted');
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'ar',
  };
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) {
    await registration.showNotification(title, options);
  } else {
    new Notification(title, options);
  }
}

async function createAndroidNotificationChannels(): Promise<void> {
  await LocalNotifications.createChannel({
    id: NOTIFICATION_CHANNEL_ID,
    name: 'تذكيرات الأذكار والصلاة',
    importance: 5,
    visibility: 1,
    vibration: true,
    sound: 'adhan_alert',
  });
  await LocalNotifications.createChannel({
    id: ADHAN_FULL_CHANNEL_ID,
    name: 'الأذان الكامل',
    importance: 5,
    visibility: 1,
    vibration: true,
    sound: 'adhan_full',
  });
  await LocalNotifications.createChannel({
    id: ADHAN_SHORT_CHANNEL_ID,
    name: 'الأذان المختصر',
    importance: 5,
    visibility: 1,
    vibration: true,
    sound: 'adhan_short',
  });
}

export async function scheduleTestAdhanNotification(title: string, body: string): Promise<void> {
  if (isNativeAndroid()) await createAndroidNotificationChannels();
  const channelId =
    getDefaultAdhanType() === 'short' ? ADHAN_SHORT_CHANNEL_ID : ADHAN_FULL_CHANNEL_ID;
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 890000 + (Date.now() % 10000),
        title,
        body,
        schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true },
        ...(isNativeAndroid()
          ? {
              channelId,
              sound: channelId === ADHAN_SHORT_CHANNEL_ID ? 'adhan_short' : 'adhan_full',
            }
          : {}),
      },
    ],
  });
}

function apiDate(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
}

function dateAtTime(date: Date, time: string): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return null;
  const result = new Date(date);
  result.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return result;
}

export async function scheduleAndroidReminders(settings: AppSettings): Promise<void> {
  if (!isNativeAndroid()) return;

  const active =
    settings.notifications.enabled ||
    settings.notifications.adhanEnabled;
  const adhanChannelId =
    getDefaultAdhanType() === 'short' ? ADHAN_SHORT_CHANNEL_ID : ADHAN_FULL_CHANNEL_ID;
  if (!active) {
    const pending = await LocalNotifications.getPending();
    const managed = pending.notifications
      .filter(({ id }) => id >= 1 && id < 200000)
      .map(({ id }) => ({ id }));
    if (managed.length) await LocalNotifications.cancel({ notifications: managed });
    return;
  }

  const permission = await LocalNotifications.checkPermissions();
  if (permission.display !== 'granted') return;

  await createAndroidNotificationChannels();

  const pending = await LocalNotifications.getPending();
  const managed = pending.notifications
    .filter(({ id }) => id >= 1 && id < 200000)
    .map(({ id }) => ({ id }));
  if (managed.length) await LocalNotifications.cancel({ notifications: managed });

  const notifications: LocalNotificationSchema[] = [];
  const addAt = (
    id: number,
    title: string,
    body: string,
    at: Date | null,
    channelId = NOTIFICATION_CHANNEL_ID
  ) => {
    if (!at || at <= new Date()) return;
    notifications.push({
      id,
      title,
      body,
      schedule: { at, allowWhileIdle: true },
      channelId,
      sound:
        channelId === ADHAN_FULL_CHANNEL_ID
          ? 'adhan_full'
          : channelId === ADHAN_SHORT_CHANNEL_ID
          ? 'adhan_short'
          : 'adhan_alert',
    });
  };
  const dates = Array.from({ length: 7 }, (_, dayIndex) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + dayIndex);
    return { date, dayIndex };
  });

  const needsPrayerData =
    (settings.notifications.enabled && settings.notifications.whiteDaysFasting) ||
    (settings.notifications.enabled && settings.notifications.prayers) ||
    settings.notifications.adhanEnabled;
  const prayerDates = needsPrayerData
    ? await Promise.all(
        dates.map(async ({ date, dayIndex }) => {
          try {
            const data = await fetchPrayerTimes(settings, date);
            if (data.sourceDate === apiDate(date)) return { date, dayIndex, data };
            const expectedCityLabel =
              settings.useGps && settings.coords ? 'موقعك الحالي (GPS)' : settings.cityLabel;
            if (data.isCached && data.cityLabel === expectedCityLabel) {
              return { date, dayIndex, data: { ...data, sourceDate: apiDate(date) } };
            }
            return null;
          } catch (error) {
            console.error('Could not fetch prayer data for Android reminder scheduling.', error);
            return null;
          }
        })
      )
    : [];

  if (settings.notifications.enabled) {
    dates.forEach(({ date, dayIndex }) => {
      if (settings.notifications.morningAdhkar) {
        addAt(
          10 + dayIndex * 10,
          'أذكار للمسلم — أذكار الصباح',
          'حان موعد أذكار الصباح وحفظ الله.',
          dateAtTime(date, settings.notifications.morningTime)
        );
      }
      if (settings.notifications.eveningAdhkar) {
        addAt(
          11 + dayIndex * 10,
          'أذكار للمسلم — أذكار المساء',
          'حان موعد أذكار المساء.',
          dateAtTime(date, settings.notifications.eveningTime)
        );
      }
      if (settings.notifications.wird) {
        addAt(
          12 + dayIndex * 10,
          'أذكار للمسلم — الورد القرآني',
          'لا تنسَ قراءة وردك اليومي من القرآن الكريم.',
          dateAtTime(date, settings.notifications.wirdTime)
        );
      }
      if (settings.notifications.fridayKahf && date.getDay() === 5) {
        addAt(
          13 + dayIndex * 10,
          'أذكار للمسلم — جمعة مباركة',
          'لا تنسَ قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ.',
          dateAtTime(date, '10:00')
        );
      }
      if (settings.notifications.monThuFasting && date.getDay() === 0) {
        addAt(
          14 + dayIndex * 10,
          'تذكير بصيام الإثنين',
          'غدًا الإثنين، سنة نبوية مباركة — لا تنسَ النية والسحور.',
          dateAtTime(date, '20:00')
        );
      }
      if (settings.notifications.monThuFasting && date.getDay() === 3) {
        addAt(
          15 + dayIndex * 10,
          'تذكير بصيام الخميس',
          'غدًا الخميس، سنة نبوية مباركة — لا تنسَ النية والسحور.',
          dateAtTime(date, '20:00')
        );
      }
    });
    if (settings.notifications.dhikrReminderEnabled) {
      const intervalMinutes = Math.max(1, settings.notifications.dhikrIntervalMinutes);
      const now = Date.now();
      const horizon = now + 7 * 24 * 60 * 60 * 1000;
      let at = new Date(now + intervalMinutes * 60 * 1000);
      let index = 0;
      while (at.getTime() <= horizon) {
        if (
          !settings.notifications.quietHoursEnabled ||
          !isInsideQuietHours(settings.notifications.quietStart, settings.notifications.quietEnd, at)
        ) {
          notifications.push({
            id: 20000 + index,
            title: 'أذكار للمسلم — ذكّر قلبك',
            body: SHORT_REMINDER_ADHKAR[index % SHORT_REMINDER_ADHKAR.length],
            schedule: { at, allowWhileIdle: true },
            channelId: NOTIFICATION_CHANNEL_ID,
            sound: 'adhan_alert',
          });
        }
        at = new Date(at.getTime() + intervalMinutes * 60 * 1000);
        index += 1;
      }
    }
  }

  if (settings.notifications.enabled && settings.notifications.whiteDaysFasting) {
    prayerDates.forEach((entry) => {
      if (entry && Number(entry.data.hijriDay) === 12) {
        addAt(
          1000 + entry.dayIndex,
          'تذكير بصيام الأيام القمرية',
          'غدًا تبدأ الأيام البيض (١٣ و١٤ و١٥ من الشهر الهجري) — صيام ثلاثة أيام كصيام الدهر.',
          dateAtTime(entry.date, '20:00')
        );
      }
    });
  }

  if (
    (settings.notifications.enabled && settings.notifications.prayers) ||
    settings.notifications.adhanEnabled
  ) {
    prayerDates.forEach((entry, dayIndex) => {
      if (!entry) return;
      PRAYER_LABELS.forEach(([key, label], prayerIndex) => {
        const at = dateAtTime(entry.date, entry.data.timings[key]);
        addAt(
          5000 + dayIndex * PRAYER_LABELS.length + prayerIndex,
          settings.notifications.adhanEnabled ? `الأذان — صلاة ${label}` : `حان وقت صلاة ${label}`,
          `حسب توقيت ${entry.data.cityLabel}`,
          at,
          settings.notifications.adhanEnabled ? adhanChannelId : NOTIFICATION_CHANNEL_ID
        );
      });
    });
  }

  if (notifications.length) {
    const result = await LocalNotifications.schedule({ notifications });
    if (result.warning) {
      console.warn('Some Android reminders may be delivered inexactly.', result.warning);
    }
  }
}
