import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import './globals.css';
import { AppShell } from '@/components/layout/app-shell';
import { PulseMark } from '@/components/ui/pulse';

export const metadata: Metadata = {
  title: 'GoogleHub',
  description: '极简桌面 AI Agent，统一调度 Google AI Pro 权益、YouTube 会员、本地工作区与 MCP 服务。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="light" suppressHydrationWarning>
      <body className="overflow-hidden antialiased">
        <AppShell>{children}</AppShell>
        <Toaster
          position="bottom-right"
          richColors
          icons={{
            success: <PulseMark size={16} variant="draw" strokeWidth={12} />,
            loading: <PulseMark size={16} variant="loading" strokeWidth={12} />,
          }}
        />
      </body>
    </html>
  );
}
