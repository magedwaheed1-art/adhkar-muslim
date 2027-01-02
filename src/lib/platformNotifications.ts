import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { AppSettings } from '../types';
import { getDefaultAdhanType } from './adhanAudio';
import { fetchPrayerTimes } from './prayer';
import { isInsideQuietHours, SHORT_REMINDER_ADHKAR } from './speech';

const NOTIFICATION_CHANNEL_ID = 'adhkar-reminders-v3';
const ADHAN_FULL_CHANNEL_ID = 'adhan-offline-full-v3';
const ADHAN_SHORT_CHANNEL_ID = 'adhan-offline-short-v3';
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
      await LocalNotifications.createChannel({
        id: NOTIFICATION_CHANNEL_ID,
        name: 'تذكيرات الأذكار والصلاة',
        importance: 4,
        vibration: true,
      });
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 900000 + (Date.now() % 100000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 1000) },
          ...(isNativeAndroid() ? { channelId: NOTIFICATION_CHANNEL_ID } : {}),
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

function nextDailyAt(time: string): Date | null {
  const now = new Date();
  const result = dateAtTime(now, time);
  if (result && result <= now) result.setDate(result.getDate() + 1);
  return result;
}

function nextWeekdayAt(weekday: number, time: string): Date | null {
  const now = new Date();
  const result = dateAtTime(now, time);
  if (!result) return null;
  const daysUntil = (weekday - now.getDay() + 7) % 7;
  result.setDate(result.getDate() + daysUntil);
  if (result <= now) result.setDate(result.getDate() + 7);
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
    every?: 'day' | 'week',
    channelId = NOTIFICATION_CHANNEL_ID
  ) => {
    if (!at || at <= new Date()) return;
    notifications.push({
      id,
      title,
      body,
      schedule: { at, ...(every ? { every } : {}), allowWhileIdle: true },
            channelId,
      sound: channelId === ADHAN_FULL_CHANNEL_ID ? 'adhan_full' : channelId === ADHAN_SHORT_CHANNEL_ID ? 'adhan_short' : 'adhan_alert',
    });
  };
  const addDaily = (id: number, title: string, body: string, time: string) => {
    addAt(id, title, body, nextDailyAt(time), 'day');
  };

  const needsPrayerData =
    (settings.notifications.enabled && settings.notifications.whiteDaysFasting) ||
    (settings.notifications.enabled && settings.notifications.prayers) ||
    settings.notifications.adhanEnabled;
  const prayerDates = needsPrayerData
    ? await Promise.all(
        Array.from({ length: 7 }, (_, index) => {
          const date = new Date();
          date.setDate(date.getDate() + index);
          return date;
        }).map(async (date) => {
          try {
            const data = await fetchPrayerTimes(settings, date);
            if (data.sourceDate === apiDate(date)) return { date, data };
            const expectedCityLabel =
              settings.useGps && settings.coords ? 'موقعك الحالي (GPS)' : settings.cityLabel;
            if (data.isCached && data.cityLabel === expectedCityLabel) {
              return { date, data: { ...data, sourceDate: apiDate(date) } };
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
    if (settings.notifications.morningAdhkar) {
      addDaily(1, 'أذكار للمسلم — أذكار الصباح', 'حان موعد أذكار الصباح وحفظ الله.', settings.notifications.morningTime);
    }
    if (settings.notifications.eveningAdhkar) {
      addDaily(2, 'أذكار للمسلم — أذكار المساء', 'حان موعد أذكار المساء.', settings.notifications.eveningTime);
    }
    if (settings.notifications.wird) {
      addDaily(3, 'أذكار للمسلم — الورد القرآني', 'لا تنسَ قراءة وردك اليومي من القرآن الكريم.', settings.notifications.wirdTime);
    }
    if (settings.notifications.fridayKahf) {
      addAt(
        4,
        'أذكار للمسلم — جمعة مباركة',
        'لا تنسَ قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ.',
        nextWeekdayAt(5, '10:00'),
        'week'
      );
    }
    if (settings.notifications.monThuFasting) {
      addAt(
        5,
        'تذكير بصيام الإثنين',
        'غدًا الإثنين، سنة نبوية مباركة — لا تنسَ النية والسحور.',
        nextWeekdayAt(0, '20:00'),
        'week'
      );
      addAt(
        6,
        'تذكير بصيام الخميس',
        'غدًا الخميس، سنة نبوية مباركة — لا تنسَ النية والسحور.',
        nextWeekdayAt(3, '20:00'),
        'week'
      );
    }
    if (settings.notifications.dhikrReminderEnabled) {
      const intervalMinutes = Math.max(1, settings.notifications.dhikrIntervalMinutes);
      const horizon = Date.now() + 24 * 60 * 60 * 1000;
      let at = new Date(Date.now() + intervalMinutes * 60 * 1000);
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
          20 + entry.date.getDate(),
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
          1000 + dayIndex * PRAYER_LABELS.length + prayerIndex,
          settings.notifications.adhanEnabled ? `الأذان — صلاة ${label}` : `حان وقت صلاة ${label}`,
          `حسب توقيت ${entry.data.cityLabel}`,
          at,
          undefined,
          settings.notifications.adhanEnabled ? adhanChannelId : NOTIFICATION_CHANNEL_ID
        );
      });
    });
  }

  await LocalNotifications.createChannel({
    id: NOTIFICATION_CHANNEL_ID,
    name: 'تذكيرات الأذكار والصلاة',
    importance: 5,
    vibration: true,
    sound: 'adhan_alert',
  });
  if (settings.notifications.adhanEnabled) {
    await LocalNotifications.createChannel({
      id: ADHAN_FULL_CHANNEL_ID,
      name: 'الأذان الكامل',
      importance: 5,
      vibration: true,
      sound: 'adhan_full',
    });
    await LocalNotifications.createChannel({
      id: ADHAN_SHORT_CHANNEL_ID,
      name: 'الأذان المختصر',
      importance: 5,
      vibration: true,
      sound: 'adhan_short',
    });
  }
  if (notifications.length) {
    const result = await LocalNotifications.schedule({ notifications });
    if (result.warning) {
      console.warn('Some Android reminders may be delivered inexactly.', result.warning);
    }
  }
}
