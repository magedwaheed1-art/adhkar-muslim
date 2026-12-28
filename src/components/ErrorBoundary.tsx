import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      let friendly = 'حدث خطأ أثناء تشغيل هذه الصفحة. يمكنك إعادة المحاولة بأمان دون فقدان بياناتك المحفوظة.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed && parsed.error) {
          friendly = `تعذرت مزامنة البيانات مع السحابة (${parsed.error}). تأكد من الاتصال وصلاحيات الحساب ثم أعد المحاولة.`;
        }
      } catch {
        // Keep friendly Arabic fallback message
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F7F2E7] dark:bg-[#091914] text-[#1B2B25] dark:text-[#EDE5D2] flex items-center justify-center p-5"
        >
          <div className="max-w-md w-full rounded-3xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] p-6 text-center space-y-4 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-600/10 text-red-700 dark:text-red-400 flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              تنبيه تقني
            </h1>
            <p className="text-sm text-[#5C6B63] dark:text-[#C8D3CD] leading-relaxed">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-[#0E3B2E] text-[#FFFCF5] text-sm font-bold cursor-pointer hover:bg-[#134A3A] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة تحميل التطبيق</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
