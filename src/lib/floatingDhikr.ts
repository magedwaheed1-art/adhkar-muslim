import { Capacitor, registerPlugin } from '@capacitor/core';

interface FloatingDhikrPlugin {
  hasOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<void>;
  setEnabled(options: { enabled: boolean; intervalMs: number }): Promise<void>;
}

const floatingDhikr = registerPlugin<FloatingDhikrPlugin>('FloatingDhikr');

function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function hasFloatingDhikrOverlayPermission(): Promise<boolean> {
  if (!isAndroidNative()) return true;
  return (await floatingDhikr.hasOverlayPermission()).granted;
}

export async function requestFloatingDhikrOverlayPermission(): Promise<void> {
  if (!isAndroidNative()) return;
  await floatingDhikr.requestOverlayPermission();
}

export async function setFloatingDhikrEnabled(enabled: boolean, intervalMs: number): Promise<void> {
  if (!isAndroidNative()) return;
  await floatingDhikr.setEnabled({ enabled, intervalMs });
}
