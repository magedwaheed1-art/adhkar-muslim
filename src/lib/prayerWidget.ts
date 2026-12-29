import { Capacitor, registerPlugin } from '@capacitor/core';
import { AppSettings } from '../types';
import { PrayerTimesData } from './prayer';

interface PrayerWidgetPlugin {
  updatePrayerData(options: {
    useGps: boolean;
    coords: AppSettings['coords'];
    city: string;
    cityLabel: string;
    country: string;
    method: number;
    hijriDate: string;
    timings: PrayerTimesData['timings'];
  }): Promise<void>;
}

const prayerWidget = registerPlugin<PrayerWidgetPlugin>('PrayerWidget');

export async function syncPrayerWidget(
  data: PrayerTimesData,
  settings: AppSettings
): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await prayerWidget.updatePrayerData({
      useGps: settings.useGps,
      coords: settings.coords,
      city: settings.city,
      cityLabel: data.cityLabel,
      country: settings.country,
      method: settings.calculationMethod,
      hijriDate: data.hijriDate,
      timings: data.timings,
    });
  } catch (error) {
    console.error('Could not update Android prayer-time widget.', error);
  }
}
