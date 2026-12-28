import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, Clock, Loader2, RotateCcw } from 'lucide-react';
import { fetchRamadanImsakiyah, formatTime12h, RamadanDay } from '../lib/prayer';
import {
  RAMADAN_BANNER_URL,
  readStorage,
  STORAGE_KEYS,
  toArabicDigits,
  writeStorage,
} from '../lib/storage';
import { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
}

interface RamadanScheduleItem {
  id: string;
  period: string;
  title: string;
  detail: string;
}

const DAILY_RAMADAN_SCHEDULE: RamadanScheduleItem[] = [
  {
    id: 'suhoor',
    period: 'قبل الفجر',
    title: 'السحور وركعتا التهجد',
    detail: 'تسحّروا فإن في السحور بركة، مع استغفار بالأسحار والدعاء.',
  },
  {
    id: 'fajr',
    period: 'الفجر',
    title: 'سنة الفجر وصلاة الفجر في وقتها',
    detail: 'ركعتا الفجر خير من الدنيا وما فيها.',
  },
  {
    id: 'morning_adhkar',
    period: 'بعد الفجر',
    title: 'أذكار الصباح والذكر حتى الشروق',
    detail: 'قراءة أذكار الصباح مع تسبيح وذكر هادئ.',
  },
  {
    id: 'quran_fajr',
    period: 'الصباح',
    title: 'ورد القرآن (بعد الفجر)',
    detail: 'قراءة ٤ صفحات على الأقل بتدبر وخشوع.',
  },
  {
    id: 'duha',
    period: 'الضحى',
    title: 'صلاة الضحى',
    detail: 'ركعتان إلى ثماني ركعات شكرًا لله.',
  },
  {
    id: 'dhuhr',
    period: 'الظهر',
    title: 'صلاة الظهر والسنن الرواتب',
    detail: '٤ ركعات قبل الظهر وركعتان بعدها + ورد قراءة.',
  },
  {
    id: 'asr',
    period: 'العصر',
    title: 'صلاة العصر وأذكار المساء',
    detail: 'المحافظة على صلاة العصر وقراءة أذكار المساء.',
  },
  {
    id: 'quran_asr',
    period: 'بعد العصر',
    title: 'استكمال الجزء اليومي من المصحف',
    detail: 'إتمام ١٠ صفحات إضافية لإكمال جزء يوميًا.',
  },
  {
    id: 'dua_iftar',
    period: 'قبل المغرب',
    title: 'ساعة الاستجابة والدعاء قبل الإفطار',
    detail: 'للصائم عند فطره دعوة لا تُرد.',
  },
  {
    id: 'maghrib',
    period: 'المغرب',
    title: 'الإفطار على تمر وماء وصلاة المغرب',
    detail: 'ذهب الظمأ وابتلت العروق وثبت الأجر إن شاء الله.',
  },
  {
    id: 'isha',
    period: 'العشاء',
    title: 'صلاة العشاء والسنة الراتبة',
    detail: 'التهيؤ لصلاة القيام بقلب حاضر.',
  },
  {
    id: 'tarawih',
    period: 'الليل',
    title: 'صلاة التراويح والوتر',
    detail: 'من قام رمضان إيمانًا واحتسابًا غُفر له ما تقدم من ذنبه.',
  },
];

type RamadanProgramMap = Record<string, string[]>;

export const RamadanView: React.FC<Props> = ({ settings }) => {
  const [tab, setTab] = useState<'program' | 'imsakiyah'>('program');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [programMap, setProgramMap] = useState<RamadanProgramMap>(() =>
    readStorage<RamadanProgramMap>(STORAGE_KEYS.ramadanProgram, {})
  );

  const [days, setDays] = useState<RamadanDay[]>([]);
  const [isCached, setIsCached] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fastedDays, setFastedDays] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.ramadanDone, [])
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchRamadanImsakiyah(settings, 1448)
      .then((res) => {
        if (active) {
          setDays(res.days);
          setIsCached(Boolean(res.isCached));
        }
      })
      .catch(() => {
        if (active) setError('تعذر تحميل إمساكية رمضان ١٤٤٨ هـ، تحقق من الاتصال بالإنترنت.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [settings.city, settings.country, settings.calculationMethod, settings.useGps, settings.coords]);

  const toggleDay = (d: number) => {
    const next = fastedDays.includes(d)
      ? fastedDays.filter((x) => x !== d)
      : [...fastedDays, d];
    setFastedDays(next);
    writeStorage(STORAGE_KEYS.ramadanDone, next);
  };

  const dayKey = `day_${selectedDay}`;
  const doneIds = programMap[dayKey] || [];
  const doneCount = doneIds.length;
  const totalTasks = DAILY_RAMADAN_SCHEDULE.length;
  const pct = Math.round((doneCount / totalTasks) * 100);

  const toggleTask = (taskId: string) => {
    const current = programMap[dayKey] || [];
    const nextDay = current.includes(taskId)
      ? current.filter((x) => x !== taskId)
      : [...current, taskId];
    const nextMap = { ...programMap, [dayKey]: nextDay };
    setProgramMap(nextMap);
    writeStorage(STORAGE_KEYS.ramadanProgram, nextMap);
  };

  const markAllDay = () => {
    const nextMap = {
      ...programMap,
      [dayKey]: DAILY_RAMADAN_SCHEDULE.map((t) => t.id),
    };
    setProgramMap(nextMap);
    writeStorage(STORAGE_KEYS.ramadanProgram, nextMap);
  };

  const resetDay = () => {
    const nextMap = { ...programMap, [dayKey]: [] };
    setProgramMap(nextMap);
    writeStorage(STORAGE_KEYS.ramadanProgram, nextMap);
  };

  return (
    <div className="space-y-5">
      {/* Banner */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0E3B2E] text-[#F7F2E7] shadow-sm">
        <img
          src={RAMADAN_BANNER_URL}
          alt="رمضان والبرنامج اليومي"
          referrerPolicy="no-referrer"
          className="w-full h-40 sm:h-48 object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08271E] via-[#08271E]/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-quran text-2xl sm:text-3xl font-bold">
              البرنامج الرمضاني والإمساكية
            </h2>
            <p className="text-xs text-[#DFCFA9] mt-0.5">
              {settings.useGps ? 'موقعك الحالي' : settings.cityLabel}
              {isCached ? ' · محفوظة محليًا' : ''} · صيام مسجّل: {toArabicDigits(fastedDays.length)} يوم
            </p>
          </div>
        </div>
      </section>

      {/* Top Mode Tabs: Daily Ramadan Schedule | Imsakiyah (#59) */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EDE6D4] dark:bg-[#0D211A]">
        <button
          type="button"
          onClick={() => setTab('program')}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'program'
              ? 'bg-[#0E3B2E] text-[#F7F2E7] shadow-sm'
              : 'text-[#5C6B63] dark:text-[#A6B8AF]'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>البرنامج اليومي (الفجر للتراويح)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('imsakiyah')}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'imsakiyah'
              ? 'bg-[#0E3B2E] text-[#F7F2E7] shadow-sm'
              : 'text-[#5C6B63] dark:text-[#A6B8AF]'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>إمساكية رمضان ١٤٤٨ هـ</span>
        </button>
      </div>

      {/* TAB 1: DAILY RAMADAN SCHEDULE (Fajr -> Tarawih) */}
      {tab === 'program' && (
        <div className="space-y-4">
          {/* Day selector (1..30) */}
          <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
                جدول اليوم {toArabicDigits(selectedDay)} من رمضان
              </div>
              <div className="text-xs font-bold text-[#93702C] dark:text-[#DFCFA9] tabular-nums">
                {toArabicDigits(doneCount)} / {toArabicDigits(totalTasks)} ({toArabicDigits(pct)}٪)
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[#E5DCC6] dark:bg-[#1E4739] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#B89348] to-[#0E3B2E] dark:to-[#DFCFA9] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((dayNum) => {
                const count = (programMap[`day_${dayNum}`] || []).length;
                const active = selectedDay === dayNum;
                const full = count === totalTasks;
                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => setSelectedDay(dayNum)}
                    className={`min-w-[40px] h-9 px-2 rounded-xl text-xs font-bold tabular-nums shrink-0 cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#0E3B2E] border-[#0E3B2E] text-[#DFCFA9]'
                        : full
                        ? 'bg-[#B89348]/20 border-[#B89348] text-[#0E3B2E] dark:text-[#DFCFA9]'
                        : 'bg-[#F7F2E7] dark:bg-[#091914] border-[#E5DCC6] dark:border-[#1E4739] text-[#5C6B63] dark:text-[#A6B8AF]'
                    }`}
                  >
                    {toArabicDigits(dayNum)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={markAllDay}
                className="px-3 min-h-[34px] rounded-xl bg-[#0E3B2E] text-[#F7F2E7] text-xs font-semibold cursor-pointer"
              >
                تحديد جميع أعمال اليوم ✓
              </button>
              <button
                type="button"
                onClick={resetDay}
                className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-xl border border-[#E5DCC6] dark:border-[#1E4739] text-xs font-semibold text-[#5C6B63] dark:text-[#8DA399] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة تعيين اليوم</span>
              </button>
            </div>
          </div>

          {/* Interactive Schedule Timeline from Fajr to Tarawih */}
          <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739] overflow-hidden">
            {DAILY_RAMADAN_SCHEDULE.map((item) => {
              const checked = doneIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleTask(item.id)}
                  className={`w-full flex items-start gap-3 p-4 text-right transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#0E3B2E]/6 dark:bg-[#175943]/25'
                      : 'hover:bg-[#0E3B2E]/3 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="pt-0.5 shrink-0">
                    {checked ? (
                      <CheckCircle2 className="w-5 h-5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#B89348]/75" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          checked
                            ? 'line-through text-[#5C6B63] dark:text-[#8DA399]'
                            : 'text-[#0E3B2E] dark:text-[#F7F2E7]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-[#B89348]/18 text-[#93702C] dark:text-[#DFCFA9] whitespace-nowrap shrink-0">
                        {item.period}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6B63] dark:text-[#8DA399] mt-1 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: RAMADAN IMSAKIYAH 1448H */}
      {tab === 'imsakiyah' && (
        <div className="space-y-4">
          <p className="text-xs text-[#5C6B63] dark:text-[#C8D3CD] px-1 leading-relaxed">
            المواعيد محسوبة فلكيًا عبر خدمة AlAdhan لشهر رمضان ١٤٤٨ هـ (تبدأ تقريبًا في فبراير ٢٠٢٧م وقد تختلف بيوم واحد حسب ثبوت رؤية الهلال). اضغط على الدائرة لتسجيل أيام صيامك.
          </p>

          {loading && (
            <div className="py-12 flex flex-col items-center gap-2 text-[#5C6B63]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0E3B2E] dark:text-[#DFCFA9]" />
              <span className="text-xs">جاري تحميل إمساكية رمضان...</span>
            </div>
          )}

          {!loading && error && (
            <div className="p-6 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] text-center text-sm">
              {error}
            </div>
          )}

          {!loading && !error && days.length > 0 && (
            <div className="rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-[#0E3B2E] text-[#F7F2E7]">
                    <tr>
                      <th className="py-3 px-2.5 text-center font-semibold">تم</th>
                      <th className="py-3 px-2.5 text-right font-semibold">رمضان</th>
                      <th className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">الميلادي</th>
                      <th className="py-3 px-2.5 text-center font-semibold">الإمساك</th>
                      <th className="py-3 px-2.5 text-center font-semibold">الفجر</th>
                      <th className="py-3 px-2.5 text-center font-semibold">المغرب</th>
                      <th className="py-3 px-2.5 text-center font-semibold hidden sm:table-cell">العشاء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DCC6]/70 dark:divide-[#1E4739]">
                    {days.map((d) => {
                      const done = fastedDays.includes(d.hijriDay);
                      return (
                        <tr
                          key={d.hijriDay}
                          className={done ? 'bg-[#0E3B2E]/6 dark:bg-[#175943]/25' : ''}
                        >
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => toggleDay(d.hijriDay)}
                              aria-label={`تسجيل صيام يوم ${d.hijriDay}`}
                              className="w-8 h-8 inline-flex items-center justify-center cursor-pointer"
                            >
                              {done ? (
                                <CheckCircle2 className="w-4.5 h-4.5 text-[#0E3B2E] dark:text-[#DFCFA9]" />
                              ) : (
                                <Circle className="w-4.5 h-4.5 text-[#B89348]/70" />
                              )}
                            </button>
                          </td>
                          <td className="py-2.5 px-2.5 font-bold text-[#0E3B2E] dark:text-[#F7F2E7] whitespace-nowrap">
                            {toArabicDigits(d.hijriDay)} · {d.weekdayAr}
                          </td>
                          <td className="py-2.5 px-2.5 text-[#5C6B63] dark:text-[#8DA399] tabular-nums whitespace-nowrap text-xs">
                            {d.gregorianDate}
                          </td>
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {formatTime12h(d.imsak)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-semibold tabular-nums whitespace-nowrap text-[#0E3B2E] dark:text-[#DFCFA9]">
                            {formatTime12h(d.fajr)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold tabular-nums whitespace-nowrap text-[#93702C] dark:text-[#DFCFA9]">
                            {formatTime12h(d.maghrib)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap hidden sm:table-cell">
                            {formatTime12h(d.isha)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
